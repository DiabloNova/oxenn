import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, authorizeApiRequest } from "@/services/auth/authorization";

const competitiveRequestSchema = z.object({
  userUrl: z.string().url("لطفاً آدرس وب‌سایت خود را به صورت صحیح وارد کنید."),
  competitorUrls: z.array(
    z.string().url("لطفاً آدرس‌های معتبر برای رقبا وارد کنید."),
  ).min(1, "حداقل وارد کردن یک رقیب الزامی است.")
    .max(5, "حداکثر ۵ رقیب قابل تحلیل است."),
  analysisDepth: z.enum(["quick", "standard", "deep"]).optional().default("standard"),
});

/**
 * Kept as a client contract while the evidence-backed competitive pipeline is
 * being connected to persisted CrawlResult and Brand/Project/Website ownership.
 */
export interface CompetitiveAnalysisResponse {
  overallScore: number;
  marketPosition: "leader" | "challenger" | "follower" | "niche";
  competitorComparison: Array<{
    competitorUrl: string;
    competitorName: string;
    overallScore: number;
    winProbability: number;
    strengths: string[];
    weaknesses: string[];
    headToHead: {
      content: { user: number; competitor: number };
      technical: { user: number; competitor: number };
      seo: { user: number; competitor: number };
      brand: { user: number; competitor: number };
    };
  }>;
  competitiveAdvantages: Array<{
    category: string;
    advantage: string;
    impact: "high" | "medium" | "low";
    howToLeverage: string;
  }>;
  gapAnalysis: Array<{
    category: string;
    gap: string;
    severity: "critical" | "warning" | "info";
    recommendedAction: string;
    estimatedEffort: "easy" | "medium" | "hard";
  }>;
  strategicOpportunities: Array<{
    opportunity: string;
    potential: "high" | "medium" | "low";
    timeToImpact: string;
    actionPlan: string;
  }>;
  marketInsights: {
    totalCompetitorsAnalyzed: number;
    avgIndustryScore: number;
    userRanking: number;
    topIndustryTrends: string[];
  };
  radar?: unknown;
  radarUnavailableReason?: "brand_not_configured";
}

/** Stable machine-readable response for the temporary evidence gate. */
export interface CompetitiveAnalysisUnavailableResponse {
  error: "evidence_pipeline_unavailable";
  code: "REAL_CRAWL_EVIDENCE_REQUIRED";
  message: string;
}

/**
 * Analysis is deliberately unavailable until URLs are crawled and the resulting
 * observations are linked to an explicitly selected Brand. This endpoint must
 * not fabricate scores, ask an LLM to guess website performance, or persist
 * candidates/results as if a crawl had taken place.
 */
export async function POST(req: NextRequest) {
  try {
    await authorizeApiRequest(req);

    let requestBody: unknown;
    try {
      requestBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: "invalid_request", message: "Request body must contain valid JSON." },
        { status: 400 },
      );
    }

    const parsed = competitiveRequestSchema.safeParse(requestBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "invalid_request",
          message: parsed.error.issues[0]?.message || "درخواست نامعتبر است.",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        error: "evidence_pipeline_unavailable",
        code: "REAL_CRAWL_EVIDENCE_REQUIRED",
        message: "تحلیل رقابتی تا زمان اتصال خزش واقعی به وب‌سایت و پروفایل تأییدشده برند فعال نیست. هیچ امتیاز یا یافته نمونه‌ای ساخته یا ذخیره نشده است.",
      },
      { status: 503 },
    );
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      const errorCode =
        error.statusCode === 401
          ? "unauthorized"
          : error.statusCode === 409
            ? "workspace_required"
            : "forbidden";

      return NextResponse.json(
        {
          error: errorCode,
          message: error.message,
        },
        { status: error.statusCode },
      );
    }

    console.error("[Competitive Analysis API Route Error]:", error);
    return NextResponse.json(
      { error: "internal_server_error", message: "خطای داخلی سرور رخ داده است." },
      { status: 500 },
    );
  }
}
