import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AuthorizationError } from "@/services/auth/authorization";

const { authorizeApiRequestMock } = vi.hoisted(() => ({
  authorizeApiRequestMock: vi.fn(),
}));

vi.mock("@/services/auth/authorization", async () => {
  const actual = await vi.importActual<typeof import("@/services/auth/authorization")>(
    "@/services/auth/authorization",
  );
  return { ...actual, authorizeApiRequest: authorizeApiRequestMock };
});

import { POST } from "@/app/api/v1/analysis/competitive/route";

function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/v1/analysis/competitive", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("competitive analysis API evidence gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authorizeApiRequestMock.mockResolvedValue({
      tenantId: "tenant-test",
      userId: "user-test",
    });
  });

  it("does not fabricate or persist a report before crawl evidence is connected", async () => {
    const response = await POST(makeRequest({
      userUrl: "https://brand.example",
      competitorUrls: ["https://competitor.example"],
      analysisDepth: "standard",
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({
      error: "evidence_pipeline_unavailable",
      code: "REAL_CRAWL_EVIDENCE_REQUIRED",
    });
    expect(body.message).toContain("هیچ امتیاز یا یافته نمونه‌ای ساخته یا ذخیره نشده است");
    expect(authorizeApiRequestMock).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed JSON before entering the unavailable state", async () => {
    const request = new NextRequest("http://localhost/api/v1/analysis/competitive", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("invalid_request");
  });

  it("rejects an invalid URL or empty competitor list", async () => {
    const invalidUrl = await POST(makeRequest({
      userUrl: "not-a-url",
      competitorUrls: ["https://competitor.example"],
    }));
    const noCompetitor = await POST(makeRequest({
      userUrl: "https://brand.example",
      competitorUrls: [],
    }));

    expect(invalidUrl.status).toBe(400);
    expect(noCompetitor.status).toBe(400);
  });

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
    [409, "workspace_required"],
  ] as const)("preserves authorization status %i", async (status, errorLabel) => {
    authorizeApiRequestMock.mockRejectedValueOnce(
      new AuthorizationError(status, errorLabel),
    );

    const response = await POST(makeRequest({
      userUrl: "https://brand.example",
      competitorUrls: ["https://competitor.example"],
    }));

    expect(response.status).toBe(status);
    expect((await response.json()).error).toBe(errorLabel);
  });
});
