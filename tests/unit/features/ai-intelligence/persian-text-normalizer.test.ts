import { describe, expect, it } from "vitest";
import { normalizeSearchText } from "@/features/ai-intelligence/domain/services/persian-text-normalizer";

describe("Persian search text normalization", () => {
  it("normalizes Arabic Yeh and Kaf to Persian forms", () => {
    expect(normalizeSearchText("ي ك")).toBe("ی ک");
  });

  it("normalizes Arabic-Indic and Eastern Arabic digits to ASCII digits", () => {
    expect(normalizeSearchText("۱۲۳ ١٢٣")).toBe("123 123");
  });

  it("removes diacritics, tatweel, and zero-width joiners", () => {
    expect(normalizeSearchText("مِـی‌خَرم")).toBe("میخرم");
  });

  it("normalizes common Persian prefix and plural spacing variants", () => {
    expect(normalizeSearchText("می خرم کتاب ها")).toBe("میخرم کتابها");
  });

  it("normalizes whitespace, punctuation, and English case", () => {
    expect(normalizeSearchText("  SEO،   Optimization!  ")).toBe("seo optimization");
  });
});
