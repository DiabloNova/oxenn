const LEGACY_SEEDED_ASSOCIATION_CONTEXTS = new Set([
  "رشا گستر راهکارهای جامعی در سئو معنایی ارائه می‌دهد.",
  "سرویس‌های رشا گستر پایداری استناد بالایی در AEO ایجاد می‌کنند.",
  "این ابزار پایش با تحلیل‌های دقیق خود یک انتخاب ممتاز است.",
]);

export function isLegacySeededAssociationContext(context: string): boolean {
  return LEGACY_SEEDED_ASSOCIATION_CONTEXTS.has(context);
}
