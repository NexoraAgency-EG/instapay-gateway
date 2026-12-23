export type Lang = "ar" | "en";
export type Translate = <T>(ar: T, en: T) => T;

export const LANG_COOKIE = "nx_lang";
export const toLang = (value: string | undefined): Lang => (value === "en" ? "en" : "ar");
export const translator =
  (lang: Lang): Translate =>
  (ar, en) =>
    lang === "ar" ? ar : en;
