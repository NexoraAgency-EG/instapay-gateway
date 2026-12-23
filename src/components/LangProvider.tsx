"use client";

import { createContext, useContext, useMemo } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, translator, type Lang } from "@/lib/lang";

const LangContext = createContext<Lang>("ar");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang() {
  const lang = useContext(LangContext);
  return useMemo(() => {
    const locale = lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
    return {
      lang,
      t: translator(lang),
      money: (egp: number) =>
        egp.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      when: (iso: string) =>
        new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }),
    };
  }, [lang]);
}

export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, t } = useLang();
  const router = useRouter();
  const next: Lang = lang === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      lang={next}
      aria-label={t("Switch to English", "التبديل إلى العربية")}
      onClick={() => {
        document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
      className={`rounded-full px-3 py-2 text-sm font-bold text-muted hover:bg-soft hover:text-ink ${className}`}
    >
      {next === "en" ? "English" : "العربية"}
    </button>
  );
}
