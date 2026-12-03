import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { TenantContextManager } from "@/core/database/tenant-context";
import { CrawlError } from "@/features/acquisition/domain/errors";
import { CrawlOrchestrator } from "@/features/acquisition/application/orchestrator";
import { CrawlJobRepository } from "@/features/acquisition/infrastructure/persistence/postgres";
import { getSession } from "@/services/auth/session";
import { assertWorkspaceUser, AuthorizationError } from "@/services/auth/authorization";
import { subscriptionService } from "@/features/billing/services/subscription-service";
import { getCrawlerRedirectPolicy } from "@/services/crawler/redirect-policy";
import { CRAWL_POLICY_CEILINGS } from "@/features/acquisition/domain/policy";

const requestSchema = z.object({
  requestedUrl: z.string().min(1),
  policy: z
    .object({
      maxPages: z.number().int().optional(),
      maxDepth: z.number().int().optional(),
      maxDurationMs: z.number().int().optional(),
      maxResponseBytes: z.number().int().optional(),
      maxTotalBytes: z.number().int().positive().optional(),
      maxRedirects: z.number().int().min(0).optional(),
      maxConcurrency: z.number().int().optional(),
      requestTimeoutMs: z.number().int().optional(),
      connectTimeoutMs: z.number().int().optional(),
      maxAttempts: z.number().int().optional(),
      retryBaseDelayMs: z.number().int().optional(),
      retryMaxDelayMs: z.number().int().optional(),
      allowedSchemes: z.array(z.string().max(16)).max(8, "At most 8 allowed schemes are supported").optional(),
      allowedContentTypes: z.array(z.string().max(128)).max(64, "At most 64 allowed content types are supported").optional(),
      robotsPolicy: z.enum(["respect", "ignore"]).optional(),
      perHostRequestsPerSecond: z.number().int().optional(),
      stripTrackingParams: z.boolean().optional(),
      cacheTtlMs: z.number().int().optional(),
      followRedirects: z.boolean().optional()
    })
    .partial()
    .optional(),
  priority: z.number().int().optional(),
  correlationId: z.string().optional(),
  traceId: z.string().optional(),
  bypassCache: z.boolean().optional()
});

function errorResponse(error: unknown): NextResponse {
  if (error instanceof CrawlError) {
    const status =
      error.code === "AUTHENTICATION_ERROR"
        ? 401
        : error.code === "INVALID_URL" ||
            error.code === "SSRF_BLOCKED" ||
            error.code === "POLICY_VIOLATION"
          ? 400
          : error.code === "RATE_LIMITED"
            ? 429
          : error.code === "CANCELLED"
            ? 409
            : 500;
    return NextResponse.json({ error: error.toPublicError() }, { status });
  }
  if (error instanceof AuthorizationError) {
    return NextResponse.json(
      { error: { code: error.statusCode === 409 ? "WORKSPACE_REQUIRED" : "AUTHORIZATION_ERROR", message: error.message } },
      { status: error.statusCode }
    );
  }
  return NextResponse.json(
    { error: { code: "UNKNOWN", message: "The crawl could not be completed." } },
    { status: 500 }
  );
}

function notFoundResponse(): NextResponse {
  return NextResponse.json(
    { error: { code: "NOT_FOUND", message: "Crawl job was not found." } },
    { status: 404 }
  );
}

async function requireRealSession(): Promise<{
  userId: string;
  tenantId: string;
}> {
  const session = await getSession();
  if (!session?.user) {
    throw new CrawlError("AUTHENTICATION_ERROR", "A real session is required");
  }
  const user = assertWorkspaceUser(session.user);
  return {
    userId: user.id,
    tenantId: user.workspaceId
  };
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const identity = await requireRealSession();
    const body = requestSchema.safeParse(await request.json());
    if (!body.success) {
      return NextResponse.json(
        { error: { code: "INVALID_URL", message: "Invalid crawl request." } },
        { status: 400 }
      );
    }
    const requestId = request.headers.get("x-request-id") ?? randomUUID();
    const orchestrator = new CrawlOrchestrator();
    const submission = await TenantContextManager.runWithTenantContext(
      identity.tenantId,
      identity.userId,
      requestId,
      async () => {
        const subscription = await subscriptionService.getEffectiveSubscription();
        const redirectPolicy = getCrawlerRedirectPolicy(subscription.effectivePlan.id);
        return orchestrator.submit(
          identity.tenantId,
          body.data.requestedUrl,
          {
            ...(body.data.policy ?? {}),
            // A caller may lower the job budget but cannot raise the platform ceiling.
            maxTotalBytes: Math.min(
              body.data.policy?.maxTotalBytes ?? CRAWL_POLICY_CEILINGS.maxTotalBytes,
              CRAWL_POLICY_CEILINGS.maxTotalBytes
            ),
            // The plan limit is a ceiling; a caller may request fewer redirects.
            maxRedirects: redirectPolicy.maxRedirects === null
              ? body.data.policy?.maxRedirects ?? null
              : Math.min(
                  body.data.policy?.maxRedirects ?? redirectPolicy.maxRedirects,
                  redirectPolicy.maxRedirects
                )
          },
          body.data.priority ?? 0,
          requestId,
          body.data.correlationId,
          body.data.traceId,
          body.data.bypassCache ?? false
        );
      }
    );
    return NextResponse.json(
      {
        jobId: submission.job?.id ?? null,
        status: submission.job?.status ?? "SUCCEEDED",
        cacheOutcome: submission.cacheOutcome,
        result: submission.result
      },
      { status: submission.job ? 202 : 200 }
    );
  } catch (error: unknown) {
    return errorResponse(error);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const identity = await requireRealSession();
    const id = request.nextUrl.searchParams.get("jobId");
    if (!id) {
      return NextResponse.json(
        { error: { code: "POLICY_VIOLATION", message: "jobId is required." } },
        { status: 400 }
      );
    }
    const job = await TenantContextManager.runWithTenantContext(
      identity.tenantId,
      identity.userId,
      request.headers.get("x-request-id") ?? randomUUID(),
      () => new CrawlJobRepository().getById(id)
    );
    return job
      ? NextResponse.json({ job })
      : notFoundResponse();
  } catch (error: unknown) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  try {
    const identity = await requireRealSession();
    const body = z
      .object({ jobId: z.string().min(1), reason: z.string().optional() })
      .safeParse(await request.json());
    if (!body.success) {
      return NextResponse.json(
        { error: { code: "POLICY_VIOLATION", message: "jobId is required." } },
        { status: 400 }
      );
    }
    const cancelled = await TenantContextManager.runWithTenantContext(
      identity.tenantId,
      identity.userId,
      request.headers.get("x-request-id") ?? randomUUID(),
      async () => {
        const repository = new CrawlJobRepository();
        const job = await repository.getById(body.data.jobId);
        if (!job) {
          return null;
        }
        return repository.cancel(
          job.id,
          job.status,
          job.version,
          body.data.reason ?? "Cancelled by user",
          identity.userId
        );
      }
    );
    return cancelled
      ? NextResponse.json({ job: cancelled })
      : notFoundResponse();
  } catch (error: unknown) {
    return errorResponse(error);
  }
}
