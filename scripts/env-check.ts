import fs from "fs";
import path from "path";
import { isValidSessionSecret, normalizeRuntimeEnvValue } from "../src/services/auth/session-secret";
import { isValidDomainVerificationSecret } from "../src/features/seo/domain/domain-verification-secret";

type Mode = "dev" | "build" | "migrate" | "test";

interface VarRule {
  name: string;
  modes: Mode[];
  required: boolean;
  // Preview can build public routes without provisioning runtime-only services.
  // Production remains strict, and any supplied value is still validated.
  optionalOnVercelPreview?: boolean;
  optionalOnDatabaseFreePreview?: boolean;
  format?: RegExp;
  formatDescription?: string;
  validate?: (value: string) => boolean;
}

const RULES: VarRule[] = [
  {
    name: "DATABASE_URL",
    modes: ["dev", "build", "migrate", "test"],
    required: true,
    optionalOnVercelPreview: true,
    format: /^postgres(ql)?:\/\/.+/,
    formatDescription: "must be a valid PostgreSQL connection URL (e.g. postgresql://user:pass@host:5432/db)",
  },
  {
    name: "MIGRATION_DATABASE_URL",
    modes: ["migrate"],
    required: false,
    format: /^postgres(ql)?:\/\/.+/,
    formatDescription: "must be a valid PostgreSQL connection URL if provided",
  },
  {
    name: "SESSION_SECRET",
    modes: ["dev", "build"],
    required: true,
    optionalOnDatabaseFreePreview: true,
    validate: isValidSessionSecret,
    formatDescription: "must be a unique non-placeholder secret of at least 32 characters",
  },
  {
    name: "DOMAIN_VERIFICATION_SECRET",
    modes: ["dev", "build"],
    required: true,
    optionalOnDatabaseFreePreview: true,
    validate: isValidDomainVerificationSecret,
    formatDescription: "must be a unique non-placeholder secret of at least 32 characters",
  },
  {
    name: "ALLOW_DB_PUSH",
    modes: ["dev", "test"],
    required: false,
    format: /^(true|false)$/,
    formatDescription: "must be 'true' or 'false'",
  },
  {
    name: "DB_PUSH_TARGET_ID",
    modes: ["dev", "test"],
    required: false,
    format: /^[a-z0-9][a-z0-9-]{0,63}$/,
    formatDescription: "must be a lowercase reviewed target ID (1-64 letters, numbers, or hyphens)",
  },
  {
    name: "DB_PUSH_DATABASE_URL",
    modes: ["dev", "test"],
    required: false,
    format: /^postgres(ql)?:\/\/.+/,
    formatDescription: "must be a PostgreSQL connection URL if provided",
  },
  {
    name: "NEXT_PUBLIC_API_URL",
    modes: ["dev", "build"],
    required: false,
    format: /^https?:\/\/.+/,
    formatDescription: "must be a valid http(s) URL",
  },
  {
    name: "NEXT_PUBLIC_APP_URL",
    modes: ["dev", "build"],
    required: false,
    format: /^https?:\/\/.+/,
    formatDescription: "must be a valid http(s) URL",
  },
];

export function parseDotenvValue(source: string): string {
  const value = source.trimStart();
  if (!value || value.startsWith("#")) return "";

  const quote = value[0];
  if (quote === '"' || quote === "'") {
    let closingQuote = -1;
    let escaped = false;
    for (let index = 1; index < value.length; index += 1) {
      const character = value[index];
      if (quote === '"' && character === "\\" && !escaped) {
        escaped = true;
        continue;
      }
      if (character === quote && !escaped) {
        closingQuote = index;
        break;
      }
      escaped = false;
    }
    if (closingQuote < 0) return value;
    const trailing = value.slice(closingQuote + 1).trimStart();
    if (trailing && !trailing.startsWith("#")) return value;
    let parsed = value.slice(1, closingQuote);
    if (quote === '"') {
      parsed = parsed.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\(["\\])/g, "$1");
    }
    return parsed;
  }

  return value.replace(/\s+#.*$/, "").trimEnd();
}

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim().replace(/^export\s+/, "");
    const val = parseDotenvValue(trimmed.slice(eqIdx + 1));
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

const MODES: readonly Mode[] = ["dev", "build", "migrate", "test"];

export function resolveMode(modeArg?: string): Mode {
  const candidate = modeArg || process.env.APP_MODE || "dev";

  if (!MODES.includes(candidate as Mode)) {
    throw new Error(
      `Unsupported environment mode '${candidate}'. Expected one of: ${MODES.join(", ")}.`,
    );
  }

  return candidate as Mode;
}

export function validateEnv(modeArg?: string) {
  const mode = resolveMode(modeArg);
  const missing: string[] = [];
  const invalid: { name: string; reason: string }[] = [];

  const activeRules = RULES.filter((r) => r.modes.includes(mode));
  const isVercelPreviewBuild = mode === "build" && process.env.VERCEL_ENV === "preview";
  const isDatabaseFreePreviewBuild = isVercelPreviewBuild && !process.env.DATABASE_URL?.trim();

  for (const rule of activeRules) {
    const rawValue = process.env[rule.name] ?? "";
    // Authentication and SEO domain-verification secrets use the same runtime normalization.
    // db:push target inputs are trimmed by the runtime guard; all other settings retain
    // their actual runtime representation so quotes cannot hide bad values.
    const val = rule.name === "SESSION_SECRET" || rule.name === "DOMAIN_VERIFICATION_SECRET"
      ? normalizeRuntimeEnvValue(rawValue)
      : rule.name === "DB_PUSH_TARGET_ID" || rule.name === "DB_PUSH_DATABASE_URL"
        ? rawValue.trim()
        : rawValue;

    if (!val.trim()) {
      const optionalForPreview =
        (rule.optionalOnVercelPreview && isVercelPreviewBuild) ||
        (rule.optionalOnDatabaseFreePreview && isDatabaseFreePreviewBuild);
      if (rule.required && !optionalForPreview) {
        missing.push(rule.name);
      }
      continue;
    }

    if ((rule.validate && !rule.validate(val)) || (rule.format && !rule.format.test(val))) {
      invalid.push({
        name: rule.name,
        reason: rule.formatDescription || "invalid format",
      });
    }
  }

  if (mode === "build" && process.env.NODE_ENV === "production") {
    const isDatabaseFreePreview = isDatabaseFreePreviewBuild;
    const hasEmailSettings = [
      process.env.EMAIL_PROVIDER,
      process.env.MAILEROO_API_KEY,
      process.env.RESEND_API_KEY,
      process.env.EMAIL_FROM_ADDRESS,
    ].some((value) => Boolean(value?.trim()));

    // Only a Preview with no configured database may omit email credentials.
    // If a database is configured, registration can run and email delivery
    // must be configured as well. Any partially supplied settings are checked.
    if (!isDatabaseFreePreview || hasEmailSettings) {
      const provider = (process.env.EMAIL_PROVIDER ?? "maileroo").toLowerCase();
      if (provider !== "maileroo" && provider !== "resend") {
        invalid.push({ name: "EMAIL_PROVIDER", reason: "must be maileroo or resend" });
      } else {
        const keyName = provider === "maileroo" ? "MAILEROO_API_KEY" : "RESEND_API_KEY";
        if (!isDatabaseFreePreview && !process.env[keyName]?.trim()) missing.push(keyName);
      }

      const fromAddress = process.env.EMAIL_FROM_ADDRESS ?? "";
      if ((!isDatabaseFreePreview || fromAddress.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromAddress)) {
        invalid.push({ name: "EMAIL_FROM_ADDRESS", reason: "must be a valid address on the verified sending domain" });
      }
    }
  }

  if (mode === "dev" || mode === "test") {
    if (process.env.ALLOW_DB_PUSH === "true") {
      if (!process.env.DB_PUSH_TARGET_ID?.trim()) {
        missing.push("DB_PUSH_TARGET_ID");
      }
      if (!process.env.DB_PUSH_DATABASE_URL?.trim()) {
        missing.push("DB_PUSH_DATABASE_URL");
      }
    }
  }

  return { mode, missing, invalid, valid: missing.length === 0 && invalid.length === 0 };
}

if (require.main === module) {
  // Try loading .env or .env.local if present
  loadEnvFile(path.resolve(process.cwd(), ".env.local"));
  loadEnvFile(path.resolve(process.cwd(), ".env"));

  let targetMode: Mode;
  try {
    targetMode = resolveMode(process.argv[2]);
  } catch (error) {
    console.error(
      `\n❌ [env-check] ${error instanceof Error ? error.message : "Invalid environment mode."}\n`,
    );
    process.exit(1);
  }

  const result = validateEnv(targetMode);

  console.log(`[env-check] Validating environment for mode '${result.mode}'...`);

  if (!result.valid) {
    console.error(`\n❌ [env-check] Environment validation failed for mode '${result.mode}':`);
    if (result.missing.length > 0) {
      console.error(`   Missing required variables: ${result.missing.join(", ")}`);
    }
    if (result.invalid.length > 0) {
      console.error("   Invalid variable formats:");
      for (const item of result.invalid) {
        console.error(`     - ${item.name}: ${item.reason}`);
      }
    }
    console.error("\nPlease check your .env file or environment settings (see .env.example).\n");
    process.exit(1);
  }

  console.log(`✅ [env-check] Environment check passed for mode '${result.mode}'.`);
  process.exit(0);
}
