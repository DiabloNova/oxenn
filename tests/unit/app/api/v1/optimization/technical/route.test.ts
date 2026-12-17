import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const authorizationMocks = vi.hoisted(() => ({
  authorizeApiRequest: vi.fn(),
  authorizationErrorResponse: vi.fn(),
}));

vi.mock("@/services/auth/authorization", () => authorizationMocks);

import { POST } from "@/app/api/v1/optimization/technical/route";

describe("legacy technical SEO endpoint evidence boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authorizationMocks.authorizeApiRequest.mockResolvedValue({
      userId: "user-test",
      tenantId: "tenant-test",
    });
    authorizationMocks.authorizationErrorResponse.mockReturnValue(null);
  });

  it("rejects malformed URLs before returning an unavailable state", async () => {
    const request = new NextRequest("http://localhost/api/v1/optimization/technical", {
      method: "POST",
      body: JSON.stringify({ url: "not-a-url" }),
      headers: { "content-type": "application/json" },
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("returns an explicit unavailable response instead of synthetic scores", async () => {
    const request = new NextRequest("http://localhost/api/v1/optimization/technical", {
      method: "POST",
      body: JSON.stringify({ url: "https://example.test", pagesToAnalyze: 5 }),
      headers: { "content-type": "application/json" },
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.status).toBe("unavailable");
    expect(body.code).toBe("TECHNICAL_SEO_EVIDENCE_PIPELINE_UNAVAILABLE");
    expect(body).not.toHaveProperty("technicalScore");
    expect(body).not.toHaveProperty("criticalIssues");
  });
});
