import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  authorizationErrorResponse,
  authorizeApiRequest,
} from "@/services/auth/authorization";

const requestSchema = z.object({
  url: z.string().url("لطفاً یک آدرس وب‌سایت معتبر وارد کنید"),
  pagesToAnalyze: z.number().int().min(1).max(50).optional().default(10),
});

/**
 * Legacy technical SEO endpoint.
 *
 * The previous implementation returned fixed scores and heuristic findings,
 * and called an external crawler outside the canonical acquisition pipeline.
 * Until this route is connected to persisted, tenant-scoped crawl evidence,
 * it must fail closed instead of presenting synthetic metrics as observations.
 */
export async function POST(req: NextRequest) {
  try {
    await authorizeApiRequest(req);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          status: "invalid_request",
          code: "INVALID_JSON_BODY",
          message: "The request body must contain valid JSON.",
        },
        { status: 400 },
      );
    }

    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          status: "invalid_request",
          code: "INVALID_TECHNICAL_SEO_REQUEST",
          message: parsed.error.issues[0]?.message ?? "The request is invalid.",
          details: parsed.error.format(),
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        status: "unavailable",
        code: "TECHNICAL_SEO_EVIDENCE_PIPELINE_UNAVAILABLE",
        message:
          "This legacy endpoint cannot yet produce verified technical SEO findings. " +
          "No score or finding is returned until the request is executed through the approved, tenant-scoped acquisition pipeline and persisted page evidence.",
        scope: {
          url: parsed.data.url,
          requestedPages: parsed.data.pagesToAnalyze,
        },
        requiredEvidence: [
          "registered_workspace_website",
          "completed_tenant_scoped_crawl",
          "persisted_page_observations",
          "versioned_analyzer_findings",
        ],
      },
      { status: 503 },
    );
  } catch (error: unknown) {
    const authResponse = authorizationErrorResponse(error);
    if (authResponse) return authResponse;

    console.error("[Technical SEO legacy endpoint]", error);
    return NextResponse.json(
      {
        status: "failed",
        code: "TECHNICAL_SEO_REQUEST_FAILED",
        message: "The technical SEO request could not be processed.",
      },
      { status: 500 },
    );
  }
}
