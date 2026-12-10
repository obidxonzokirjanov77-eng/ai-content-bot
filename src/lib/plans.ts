/**
 * Plan feature flags. Plan rows live in the DB (admin-editable);
 * these constants describe what each flag unlocks and the seed defaults.
 */
export const FEATURES = [
  "basic", // content generator basics, script writer, AI chat
  "pro_tools", // video assistant, script rewrite, target texts, sales ideas
  "calendar", // content calendar + AI content plans
  "save", // saved ideas + favorites
  "trends", // trend analyzer + competitor analysis
  "transcribe", // audio/video → subtitles
  "business", // business strategies
  "team", // team workspace
  "advanced_stats", // analytics page
] as const;

export type Feature = (typeof FEATURES)[number];

export type PlanCode = "FREE" | "PRO" | "BUSINESS";

export const DEFAULT_PLANS: Array<{
  code: PlanCode;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  priceStarsMonthly: number;
  priceStarsYearly: number;
  currency: string;
  monthlyRequests: number;
  maxTeamMembers: number;
  features: Feature[];
  sortOrder: number;
}> = [
  {
    code: "FREE",
    name: "Free",
    description: "Asosiy vositalar bilan tanishish uchun",
    priceMonthly: 0,
    priceYearly: 0,
    priceStarsMonthly: 0,
    priceStarsYearly: 0,
    currency: "USD",
    monthlyRequests: 20,
    maxTeamMembers: 0,
    features: ["basic"],
    sortOrder: 0,
  },
  {
    code: "PRO",
    name: "Pro",
    description: "Muntazam kontent yaratuvchilar uchun",
    priceMonthly: 1200,
    priceYearly: 11500,
    priceStarsMonthly: 600,
    priceStarsYearly: 5750,
    currency: "USD",
    monthlyRequests: 400,
    maxTeamMembers: 0,
    features: ["basic", "pro_tools", "calendar", "save", "trends", "transcribe"],
    sortOrder: 1,
  },
  {
    code: "BUSINESS",
    name: "Business",
    description: "Agentliklar va bizneslar uchun",
    priceMonthly: 3900,
    priceYearly: 37400,
    priceStarsMonthly: 2000,
    priceStarsYearly: 19000,
    currency: "USD",
    monthlyRequests: 2000,
    maxTeamMembers: 10,
    features: ["basic", "pro_tools", "calendar", "save", "trends", "transcribe", "business", "team", "advanced_stats"],
    sortOrder: 2,
  },
];

/** Minimum plan that normally includes a feature (used for upgrade hints). */
export function minPlanFor(feature: Feature): PlanCode {
  for (const p of DEFAULT_PLANS) if (p.features.includes(feature)) return p.code;
  return "BUSINESS";
}

export function formatPrice(minor: number, currency: string) {
  const v = minor / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: v % 1 === 0 ? 0 : 2,
    }).format(v);
  } catch {
    return `${v} ${currency}`;
  }
}
