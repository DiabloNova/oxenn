import { createHmac, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDomainVerificationChallenge,
  DOMAIN_VERIFICATION_TTL_MS,
  hashDomainVerificationSessionToken,
  verifyDomainVerificationToken,
} from "@/features/seo/domain/domain-verification-challenge";

const DOMAIN_SECRET = randomBytes(32).toString("hex");

describe("domain verification challenge signing", () => {
  beforeEach(() => {
    vi.stubEnv("DOMAIN_VERIFICATION_SECRET", DOMAIN_SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates a signed challenge bound to one user and normalized domain", () => {
    const challenge = createDomainVerificationChallenge("user-123", "example.com", 1_800_000_000_000);
    const verified = verifyDomainVerificationToken(challenge.verification.token, "user-123", "example.com", 1_800_000_000_001);

    expect(verified).toMatchObject({
      challengeId: challenge.challengeId,
      userId: "user-123",
      domain: "example.com",
      nonceHash: challenge.nonceHash,
    });
    expect(challenge.challengeId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(challenge.nonceHash).toHaveLength(64);
    expect(challenge.nonceHash).not.toBe(verified?.nonce);
    expect(challenge.verification.recordName).toBe("_oxenn-verification.example.com");
    expect(challenge.verification.recordType).toBe("TXT");
    expect(challenge.verification.recordValue).toBe("oxenn-domain-verification=" + verified?.nonce);
  });

  it("rejects a challenge for another user or another domain", () => {
    const challenge = createDomainVerificationChallenge("user-123", "example.com");
    expect(verifyDomainVerificationToken(challenge.verification.token, "other-user", "example.com")).toBeNull();
    expect(verifyDomainVerificationToken(challenge.verification.token, "user-123", "other.example.com")).toBeNull();
  });

  it("rejects a signature made with the user's session token instead of the server secret", () => {
    const challenge = createDomainVerificationChallenge("user-123", "example.com");
    const encodedPayload = challenge.verification.token.split(".")[0];
    const sessionTokenSignature = createHmac("sha256", "user-session-token")
      .update(encodedPayload)
      .digest("base64url");

    expect(
      verifyDomainVerificationToken(encodedPayload + "." + sessionTokenSignature, "user-123", "example.com"),
    ).toBeNull();
  });

  it("rejects tampered and expired tokens", () => {
    const challenge = createDomainVerificationChallenge("user-123", "example.com", 1_800_000_000_000);
    const token = challenge.verification.token;
    const tampered = token.slice(0, -1) + (token.endsWith("a") ? "b" : "a");

    expect(verifyDomainVerificationToken(tampered, "user-123", "example.com", 1_800_000_000_001)).toBeNull();
    expect(
      verifyDomainVerificationToken(token, "user-123", "example.com", 1_800_000_000_000 + DOMAIN_VERIFICATION_TTL_MS + 1),
    ).toBeNull();
  });

  it("hashes session tokens without retaining the raw credential", () => {
    const sessionToken = randomBytes(32).toString("hex");
    const hash = hashDomainVerificationSessionToken(sessionToken);
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain(sessionToken);
  });

  it("fails closed when the dedicated signing secret is missing or too short", () => {
    vi.stubEnv("DOMAIN_VERIFICATION_SECRET", "short");
    expect(() => createDomainVerificationChallenge("user-123", "example.com")).toThrow("DOMAIN_VERIFICATION_SECRET");
  });
});
