import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApiRequest } from "@/services/auth/authorization";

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

const competitiveRequestSchema = z.object({
  userUrl: z.string().url("لطفاً آدرس وب‌سایت خود را به صورت صحیح وارد کنید."),
  competitorUrls: z.array(z.string().url("لطفاً آدرس‌های معتبر برای رقبا وارد کنید."))
    .min(1, "حداقل وارد کردن یک رقیب الزامی است.")
    .max(5, "حداکثر ۵ رقیب قابل تحلیل است."),
  analysisDepth: z.enum(["quick", "standard", "deep"]).optional().default("standard")
});

/**
 * Competitive comparison is intentionally unavailable until both sides are
 * analyzed from real crawl evidence and associated with a selected Project.
 *
 * The former endpoint generated pseudo-random scores and LLM/mock strategic
 * claims from URLs alone, then persisted them as historical analysis. URL
 * validation is not evidence of site content or performance. Keep request and
 * authorization validation, but do not fetch, score, create competitor rows,
 * call an LLM, or persist a report until the evidence-backed pipeline exists.
 */
export async function POST(req: NextRequest) {
  try {
    await authorizeApiRequest(req);

    let requestBody: unknown;
    try {
      requestBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request", message: "Request body must contain valid JSON." },
        { status: 400 }
      );
    }

    const parsedBody = competitiveRequestSchema.safeParse(requestBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error: "Invalid request",
          message: parsedBody.error.issues[0]?.message || "درخواست نامعتبر است.",
          details: parsedBody.error.flatten()
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error: "Analysis unavailable",
        code: "REAL_CRAWL_EVIDENCE_REQUIRED",
        message: "تحلیل رقابتی تا زمان اتصال وب‌سایت ثبت‌شده به داده‌های واقعی Crawl و انتخاب Project در دسترس نیست. هیچ امتیاز یا گزارشی تولید یا ذخیره نشده است."
      },
      { status: 503 }
    );
  } catch (error: unknown) {
    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error &&
      typeof (error as { statusCode?: unknown }).statusCode === "number"
        ? (error as { statusCode: number }).statusCode
        : 500;

    if (statusCode === 401 || statusCode === 403) {
      return NextResponse.json(
        { error: statusCode === 401 ? "Unauthorized" : "Forbidden", message: "دسترسی مجاز نیست." },
        { status: statusCode }
      );
    }

    console.error("[Competitive Analysis API] Request failed:", error);
    return NextResponse.json(
      { error: "Internal Server Error", message: "خطای داخلی سرور رخ داد." },
      { status: 500 }
    );
  }
}
