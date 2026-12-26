import { OwnerDefinedPage, type OwnerPageSection } from "@/components/features/dashboard/OwnerDefinedPage";

const sections: OwnerPageSection[] = [
  { id: "answer-content", titleFa: "تولید محتوای مناسب برای پاسخ‌های هوش مصنوعی", titleEn: "AI-answer-based content generation" },
  { id: "brand-citation", titleFa: "ساختار ارجاع به محتوای برند در وب‌سایت", titleEn: "Brand internal citation structure" },
  { id: "technical-issues", titleFa: "مشکلات فنی", titleEn: "Technical issues" },
  { id: "sitemap", titleFa: "نقشه سایت", titleEn: "Sitemap" },
  { id: "model-understanding", titleFa: "درک برند توسط مدل‌های زبانی", titleEn: "Brand understanding by language models" },
];

export default function GeoPage() {
  return <OwnerDefinedPage titleFa="بهینه‌سازی برای موتورهای مولد (GEO)" titleEn="Language Model Analytics (GEO)" sections={sections} />;
}
