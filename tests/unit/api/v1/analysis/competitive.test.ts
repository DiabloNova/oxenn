import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { authorizeApiRequestMock } = vi.hoisted(() => ({
  authorizeApiRequestMock: vi.fn()
}));

vi.mock("@/services/auth/authorization", async () => {
  const actual = await vi.importActual<typeof import("@/services/auth/authorization")>(
    "@/services/auth/authorization"
  );
  return { ...actual, authorizeApiRequest: authorizeApiRequestMock };
});

import { POST } from "@/app/api/v1/analysis/competitive/route";

function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/v1/analysis/competitive", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

const validBody = {
  userUrl: "https://brand.example",
  competitorUrls: ["https://competitor.example"],
  analysisDepth: "standard"
};

describe("competitive analysis API evidence gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authorizeApiRequestMock.mockResolvedValue({
      tenantId: "tenant-test",
      userId: "user-test"
    });
  });

  it("returns an explicit unavailable state and does not produce a simulated report", async () => {
    const response = await POST(makeRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({
      error: "Analysis unavailable",
      code: "REAL_CRAWL_EVIDENCE_REQUIRED"
    });
    expect(body.message).toContain("هیچ امتیاز یا گزارشی تولید یا ذخیره نشده است");
    expect(authorizeApiRequestMock).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed JSON before entering analysis", async () => {
    const request = new NextRequest("http://localhost/api/v1/analysis/competitive", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{"
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect((await response.json()).message).toContain("valid JSON");
  });

  it("validates request shape before returning the evidence gate", async () => {
    const response = await POST(makeRequest({
      userUrl: "not-a-url",
      competitorUrls: []
    }));

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("Invalid request");
  });

  it("preserves authorization failures", async () => {
    authorizeApiRequestMock.mockRejectedValueOnce(
      Object.assign(new Error("Forbidden"), { statusCode: 403 })
    );

    const response = await POST(makeRequest(validBody));
    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("Forbidden");
  });
});
