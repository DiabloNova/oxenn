export const BRAND_PROFILE_SECTION_IDS = [
  "identity",
  "market",
  "offer",
  "audience",
  "competitors",
  "voice",
  "evidence",
] as const;

export type BrandProfileSectionId = (typeof BRAND_PROFILE_SECTION_IDS)[number];

export interface BrandProfileFields {
  brandName: string;
  aliases: string[];
  industry: string;
  originCountry: string;
  marketScope: string;
  targetMarkets: string;
  primaryLanguage: string;
  additionalLanguages: string;
  offerName: string;
  offerType: string;
  offerDescription: string;
  valueProposition: string;
  differentiators: string;
  customerGroups: string;
  customerNeeds: string;
  purchaseCriteria: string;
  competitors: string;
  competitorUrls: string;
  brandTone: string;
  brandVoice: string;
  keyMessages: string;
  wordsToUse: string;
  wordsToAvoid: string;
  supportingEvidence: string;
  informationGaps: string;
}

export interface BrandProfileValues extends BrandProfileFields {
  website: string;
}

export const EMPTY_BRAND_PROFILE_FIELDS: BrandProfileFields = {
  brandName: "",
  aliases: [""],
  industry: "",
  originCountry: "",
  marketScope: "",
  targetMarkets: "",
  primaryLanguage: "",
  additionalLanguages: "",
  offerName: "",
  offerType: "",
  offerDescription: "",
  valueProposition: "",
  differentiators: "",
  customerGroups: "",
  customerNeeds: "",
  purchaseCriteria: "",
  competitors: "",
  competitorUrls: "",
  brandTone: "",
  brandVoice: "",
  keyMessages: "",
  wordsToUse: "",
  wordsToAvoid: "",
  supportingEvidence: "",
  informationGaps: "",
};

export interface BrandProfileWebsite {
  id: string;
  url: string;
  domain: string;
}

export interface BrandProfileOption {
  id: string;
  name: string;
  version: number;
}

export interface BrandProfileSnapshot {
  id: string;
  version: number;
  updatedAt: string;
  savedAt: string;
  sourceStatus: "structured" | "legacy";
  values: BrandProfileValues;
  reviewedSections: BrandProfileSectionId[];
}

export type BrandProfileLoadResult =
  | {
      success: true;
      status: "ready" | "empty" | "brand-selection-required" | "website-missing" | "website-ambiguous" | "website-inconsistent" | "brand-website-mismatch";
      canEdit: boolean;
      website?: BrandProfileWebsite;
      brands: BrandProfileOption[];
      profile?: BrandProfileSnapshot;
      message?: string;
    }
  | {
      success: false;
      code: string;
      message: string;
    };

export type BrandProfileSaveResult =
  | {
      success: true;
      profile: BrandProfileSnapshot;
    }
  | {
      success: false;
      code: string;
      message: string;
      currentVersion?: number;
    };
