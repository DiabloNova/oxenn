export const BUSINESS_SECTOR_VALUES = [
  "technology_software",
  "it_telecommunications",
  "ecommerce_retail",
  "wholesale_distribution",
  "manufacturing_industrial",
  "professional_services",
  "financial_services",
  "healthcare_medical",
  "education_training",
  "food_beverage",
  "hospitality_tourism",
  "construction_real_estate",
  "transportation_logistics",
  "automotive",
  "energy_utilities",
  "agriculture_agribusiness",
  "media_entertainment",
  "marketing_advertising",
  "fashion_apparel",
  "beauty_personal_care",
  "consumer_goods",
  "home_living",
  "sports_fitness",
  "legal_compliance",
  "human_resources",
  "security_safety",
  "environment_sustainability",
  "nonprofit_public_services",
  "other",
] as const;

export type BusinessSector = (typeof BUSINESS_SECTOR_VALUES)[number];

export const BUSINESS_SECTORS: ReadonlyArray<{
  value: BusinessSector;
  fa: string;
  en: string;
  searchFa: string;
  searchEn: string;
}> = [
  { value: "technology_software", fa: "فناوری و نرم‌افزار", en: "Technology & Software", searchFa: "فناوری و نرم‌افزار", searchEn: "technology and software" },
  { value: "it_telecommunications", fa: "فناوری اطلاعات و ارتباطات", en: "IT & Telecommunications", searchFa: "فناوری اطلاعات و ارتباطات", searchEn: "IT and telecommunications" },
  { value: "ecommerce_retail", fa: "تجارت الکترونیک و خرده‌فروشی", en: "E-commerce & Retail", searchFa: "تجارت الکترونیک و خرده‌فروشی", searchEn: "e-commerce and retail" },
  { value: "wholesale_distribution", fa: "عمده‌فروشی و توزیع", en: "Wholesale & Distribution", searchFa: "عمده‌فروشی و توزیع", searchEn: "wholesale and distribution" },
  { value: "manufacturing_industrial", fa: "تولید و صنایع", en: "Manufacturing & Industrial", searchFa: "تولید و صنایع", searchEn: "manufacturing and industrial" },
  { value: "professional_services", fa: "خدمات حرفه‌ای و مشاوره", en: "Professional Services & Consulting", searchFa: "خدمات حرفه‌ای و مشاوره", searchEn: "professional services and consulting" },
  { value: "financial_services", fa: "خدمات مالی و بیمه", en: "Financial Services & Insurance", searchFa: "خدمات مالی و بیمه", searchEn: "financial services and insurance" },
  { value: "healthcare_medical", fa: "سلامت و خدمات پزشکی", en: "Healthcare & Medical Services", searchFa: "سلامت و خدمات پزشکی", searchEn: "healthcare and medical services" },
  { value: "education_training", fa: "آموزش و یادگیری", en: "Education & Training", searchFa: "آموزش و یادگیری", searchEn: "education and training" },
  { value: "food_beverage", fa: "غذا و نوشیدنی", en: "Food & Beverage", searchFa: "غذا و نوشیدنی", searchEn: "food and beverage" },
  { value: "hospitality_tourism", fa: "گردشگری و هتلداری", en: "Hospitality & Tourism", searchFa: "گردشگری و هتلداری", searchEn: "hospitality and tourism" },
  { value: "construction_real_estate", fa: "ساخت‌وساز و املاک", en: "Construction & Real Estate", searchFa: "ساخت‌وساز و املاک", searchEn: "construction and real estate" },
  { value: "transportation_logistics", fa: "حمل‌ونقل و لجستیک", en: "Transportation & Logistics", searchFa: "حمل‌ونقل و لجستیک", searchEn: "transportation and logistics" },
  { value: "automotive", fa: "خودرو و صنایع وابسته", en: "Automotive", searchFa: "خودرو و صنایع وابسته", searchEn: "automotive" },
  { value: "energy_utilities", fa: "انرژی و خدمات زیرساختی", en: "Energy & Utilities", searchFa: "انرژی و خدمات زیرساختی", searchEn: "energy and utilities" },
  { value: "agriculture_agribusiness", fa: "کشاورزی و صنایع وابسته", en: "Agriculture & Agribusiness", searchFa: "کشاورزی و صنایع وابسته", searchEn: "agriculture and agribusiness" },
  { value: "media_entertainment", fa: "رسانه و سرگرمی", en: "Media & Entertainment", searchFa: "رسانه و سرگرمی", searchEn: "media and entertainment" },
  { value: "marketing_advertising", fa: "بازاریابی و تبلیغات", en: "Marketing & Advertising", searchFa: "بازاریابی و تبلیغات", searchEn: "marketing and advertising" },
  { value: "fashion_apparel", fa: "مد و پوشاک", en: "Fashion & Apparel", searchFa: "مد و پوشاک", searchEn: "fashion and apparel" },
  { value: "beauty_personal_care", fa: "زیبایی و مراقبت شخصی", en: "Beauty & Personal Care", searchFa: "زیبایی و مراقبت شخصی", searchEn: "beauty and personal care" },
  { value: "consumer_goods", fa: "کالاهای مصرفی", en: "Consumer Goods", searchFa: "کالاهای مصرفی", searchEn: "consumer goods" },
  { value: "home_living", fa: "خانه، دکوراسیون و لوازم خانگی", en: "Home & Living", searchFa: "خانه، دکوراسیون و لوازم خانگی", searchEn: "home and living" },
  { value: "sports_fitness", fa: "ورزش و تناسب اندام", en: "Sports & Fitness", searchFa: "ورزش و تناسب اندام", searchEn: "sports and fitness" },
  { value: "legal_compliance", fa: "خدمات حقوقی و انطباق", en: "Legal & Compliance", searchFa: "خدمات حقوقی و انطباق", searchEn: "legal and compliance" },
  { value: "human_resources", fa: "منابع انسانی و استخدام", en: "Human Resources & Recruitment", searchFa: "منابع انسانی و استخدام", searchEn: "human resources and recruitment" },
  { value: "security_safety", fa: "امنیت و خدمات حفاظتی", en: "Security & Safety", searchFa: "امنیت و خدمات حفاظتی", searchEn: "security and safety" },
  { value: "environment_sustainability", fa: "محیط زیست و پایداری", en: "Environment & Sustainability", searchFa: "محیط زیست و پایداری", searchEn: "environment and sustainability" },
  { value: "nonprofit_public_services", fa: "سازمان‌های غیرانتفاعی و خدمات عمومی", en: "Nonprofit & Public Services", searchFa: "سازمان‌های غیرانتفاعی و خدمات عمومی", searchEn: "nonprofit and public services" },
  { value: "other", fa: "سایر حوزه‌ها", en: "Other", searchFa: "سایر حوزه‌ها", searchEn: "other business sectors" },
];

export function isBusinessSector(value: unknown): value is BusinessSector {
  return typeof value === "string" && BUSINESS_SECTOR_VALUES.includes(value as BusinessSector);
}

export function getBusinessSectorSearchTerm(value: BusinessSector, language: string): string {
  const sector = BUSINESS_SECTORS.find((item) => item.value === value);
  if (!sector) return language === "fa" ? "کسب‌وکارها" : "businesses";
  return language === "fa" ? sector.searchFa : sector.searchEn;
}
