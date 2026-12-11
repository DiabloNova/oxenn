import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { getDomainVerificationSecret } from "./domain-verification-secret";

export const DOMAIN_VERIFICATION_TTL_MS = 60 * 60 * 1000;

export interface DomainVerificationChallengeResponse {
  domain: string;
  token: string;
  recordName: string;
  recordType: "TXT";
  recordValue: string;
  expiresAt: string;
}

export interface PersistedDomainVerificationChallenge {
  challengeId: string;
  nonceHash: string;
  expiresAt: Date;
  verification: DomainVerificationChallengeResponse;
}

export interface VerifiedDomainVerificationChallenge {
  challengeId: string;
  userId: string;
  domain: string;
  expiresAt: number;
  nonce: string;
  nonceHash: string;
}

interface DomainVerificationPayload {
  version: 1;
  challengeId: string;
  userId: string;
  domain: string;
  expiresAt: number;
  nonce: string;
}

const NONCE_PATTERN = /^[A-Za-z0-9_-]{24}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RECORD_VALUE_PREFIX = "oxenn-domain-verification=";

export function hashDomainVerificationNonce(nonce: string): string {
  return createHash("sha256").update(nonce).digest("hex");
}

export function hashDomainVerificationSessionToken(sessionToken: string): string {
  return createHash("sha256").update(sessionToken).digest("hex");
}

export function createDomainVerificationChallenge(
  userId: string,
  domain: string,
  now = Date.now(),
): PersistedDomainVerificationChallenge {
  const challengeId = randomUUID();
  const nonce = randomBytes(18).toString("base64url");
  const expiresAt = now + DOMAIN_VERIFICATION_TTL_MS;
  const payload: DomainVerificationPayload = {
    version: 1,
    challengeId,
    userId,
    domain,
    expiresAt,
    nonce,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", getDomainVerificationSecret())
    .update(encodedPayload)
    .digest("base64url");
  const recordName = "_oxenn-verification." + domain;
  if (Buffer.byteLength(recordName, "utf8") > 253) {
    throw new Error("Domain verification TXT record name exceeds the DNS limit.");
  }

  return {
    challengeId,
    nonceHash: hashDomainVerificationNonce(nonce),
    expiresAt: new Date(expiresAt),
    verification: {
      domain,
      token: encodedPayload + "." + signature,
      recordName,
      recordType: "TXT",
      recordValue: RECORD_VALUE_PREFIX + nonce,
      expiresAt: new Date(expiresAt).toISOString(),
    },
  };
}

export function verifyDomainVerificationToken(
  token: string,
  expectedUserId: string,
  expectedDomain: string,
  now = Date.now(),
): VerifiedDomainVerificationChallenge | null {
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encodedPayload, providedSignature] = parts;
  const expectedSignature = createHmac("sha256", getDomainVerificationSecret())
    .update(encodedPayload)
    .digest("base64url");
  const providedBytes = Buffer.from(providedSignature, "utf8");
  const expectedBytes = Buffer.from(expectedSignature, "utf8");
  if (providedBytes.length !== expectedBytes.length || !timingSafeEqual(providedBytes, expectedBytes)) return null;

  let payload: DomainVerificationPayload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as DomainVerificationPayload;
  } catch {
    return null;
  }

  if (
    !payload ||
    payload.version !== 1 ||
    typeof payload.challengeId !== "string" ||
    !UUID_PATTERN.test(payload.challengeId) ||
    payload.userId !== expectedUserId ||
    payload.domain !== expectedDomain ||
    !Number.isSafeInteger(payload.expiresAt) ||
    payload.expiresAt <= now ||
    typeof payload.nonce !== "string" ||
    !NONCE_PATTERN.test(payload.nonce)
  ) {
    return null;
  }

  return {
    challengeId: payload.challengeId,
    userId: payload.userId,
    domain: payload.domain,
    expiresAt: payload.expiresAt,
    nonce: payload.nonce,
    nonceHash: hashDomainVerificationNonce(payload.nonce),
  };
}
