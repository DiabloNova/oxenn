import { describe, expect, it } from "vitest";
import { getCanonicalHostname } from "@/features/ai-intelligence/domain/hostname";

describe("canonical hostname normalization", () => {
  it.each([
    ["example.com", "example.com"],
    ["www.example.com", "example.com"],
    ["https://www.example.com/path", "example.com"],
    ["http://Sub.Example.com:8080/path", "sub.example.com"],
    ["  example.com.  ", "example.com"],
  ])("normalizes %j", (input, expected) => {
    expect(getCanonicalHostname(input)).toBe(expected);
  });

  it.each(["", "   ", "ftp://example.com", "javascript:alert(1)", "https://", "not a url"])(
    "rejects invalid or non-HTTP(S) value %j",
    (input) => expect(getCanonicalHostname(input)).toBeNull(),
  );
});
