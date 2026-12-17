/**
 * Normalizes Persian/Arabic and English text for deterministic search matching.
 *
 * This is a lexical normalization boundary, not a transliterator, stemmer,
 * semantic matcher, or language detector. Keep original source text separately
 * for display and evidence.
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .replace(/[\u200B-\u200F\uFEFF]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
      const codePoint = digit.codePointAt(0) ?? 0;
      const ascii = codePoint >= 0x06f0 ? codePoint - 0x06f0 : codePoint - 0x0660;
      return String(ascii);
    })
    .toLocaleLowerCase("fa")
    .replace(/(^|\s)(ن?می)\s+(?=\p{L})/gu, "$1$2")
    .replace(/(\p{L})\s+(های|ها|ترین|تر)(?!\p{L})/gu, "$1$2")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
