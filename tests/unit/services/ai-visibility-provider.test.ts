import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AIVisibilityProviderRegistry,
  MockAIVisibilityProvider,
} from "@/services/ai/ai-visibility-provider";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AI visibility provider selection", () => {
  it("fails closed when no live provider credentials are configured", () => {
    vi.stubEnv("GOOGLE_AI_API_KEY", "");
    expect(() => AIVisibilityProviderRegistry.getProvider()).toThrow(
      "AI_VISIBILITY_PROVIDER_UNAVAILABLE",
    );
  });

  it("allows the deterministic mock only when explicitly requested outside production", () => {
    vi.stubEnv("NODE_ENV", "test");
    expect(AIVisibilityProviderRegistry.getProvider("mock")).toBeInstanceOf(
      MockAIVisibilityProvider,
    );
  });

  it("rejects explicit mock execution in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => AIVisibilityProviderRegistry.getProvider("mock")).toThrow(
      "AI_VISIBILITY_MOCK_FORBIDDEN",
    );
  });
});
