export const DOMAIN_VERIFICATION_SECRET_PLACEHOLDER = "replace-this-with-a-unique-domain-verification-secret";
export const DOMAIN_VERIFICATION_SECRET_MIN_LENGTH = 32;

export function isValidDomainVerificationSecret(value: string): boolean {
  return value.length >= DOMAIN_VERIFICATION_SECRET_MIN_LENGTH &&
    value !== DOMAIN_VERIFICATION_SECRET_PLACEHOLDER &&
    !/^["']/.test(value) &&
    !/["']$/.test(value);
}

export function getDomainVerificationSecret(): string {
  const secret = process.env.DOMAIN_VERIFICATION_SECRET?.trim() ?? "";
  if (!isValidDomainVerificationSecret(secret)) {
    throw new Error("DOMAIN_VERIFICATION_SECRET must be a unique, non-placeholder secret of at least 32 characters.");
  }
  return secret;
}
