import fs from "node:fs/promises";
import path from "node:path";
import type { Lang } from "./lang";

export const DOC_GROUPS: Array<{ ar: string; en: string; pages: Array<[slug: string, ar: string, en: string]> }> = [
  {
    ar: "الاستخدام",
    en: "Using it",
    pages: [
      ["start", "البداية", "Getting started"],
      ["phone", "ربط الموبايل", "Connect a phone"],
      ["confirmation", "التأكيد وحدوده", "Confirmation"],
      ["stores", "ربط المتجر", "Connect a store"],
      ["troubleshooting", "حل المشاكل", "Troubleshooting"],
    ],
  },
  {
    ar: "للمطورين",
    en: "Developers",
    pages: [
      ["api", "مرجع الـAPI", "API reference"],
      ["webhooks", "الإشعارات", "Webhooks"],
    ],
  },
  {
    ar: "التشغيل",
    en: "Running it",
    pages: [
      ["install", "التثبيت عندك", "Install it yourself"],
      ["operate", "لتجار كتير", "Many merchants"],
      ["security", "الأمان والبيانات", "Security and data"],
    ],
  },
];

export const DOC_SLUGS = DOC_GROUPS.flatMap((group) => group.pages.map(([slug]) => slug));
export const EXAMPLE_URL = "https://gateway.example.com";

export async function readDoc(slug: string, lang: Lang, gatewayUrl: string): Promise<string | null> {
  if (!DOC_SLUGS.includes(slug)) return null;
  const text = await fs.readFile(path.join(process.cwd(), "docs", lang, `${slug}.md`), "utf8");
  const usesExampleHost = slug === "operate" || slug === "install";
  return usesExampleHost ? text : text.replaceAll(EXAMPLE_URL, gatewayUrl);
}
