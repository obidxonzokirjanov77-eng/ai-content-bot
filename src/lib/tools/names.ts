import { TOOL_MAP } from "./meta";

const OTHER_TOOLS: Record<string, { uz: string; ru: string; en: string }> = {
  "trend-ideas": { uz: "Trend g‘oyalari", ru: "Идеи из трендов", en: "Trend ideas" },
  "competitor-youtube": { uz: "YouTube raqobatchi", ru: "Конкурент YouTube", en: "YouTube competitor" },
};

export function toolName(id: string, locale: "uz" | "ru" | "en") {
  return TOOL_MAP[id]?.name[locale] ?? OTHER_TOOLS[id]?.[locale] ?? id;
}
