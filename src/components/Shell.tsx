import Link from "next/link";
import type { ReactNode } from "react";
import { getLang } from "@/lib/lang-server";
import { isHosted } from "@/lib/mode";
import { NexoraLogo } from "./BrandLogos";
import { LangSwitch } from "./LangProvider";
import { ButtonLink } from "./ui";

export const GITHUB_URL = "https://github.com/NexoraAgency-EG/instapay-gateway";
export const NEXORA_URL = "https://nexora-portal.com/";

export async function SiteHeader() {
  const { t } = await getLang();
  const link = "rounded-full px-3 py-2 text-sm font-bold text-muted hover:bg-soft hover:text-ink";
  return (
    <header className="sticky top-3 z-40 mx-auto w-[min(72rem,calc(100%-1.5rem))]">
      <nav
        aria-label={t("القائمة الرئيسية", "Main")}
        className="flex items-center gap-1 rounded-full bg-white/90 p-2 ps-5 shadow-panel ring-1 ring-ink/5 backdrop-blur-md"
      >
        <Link href="/" className="me-auto flex py-2" aria-label={t("الرئيسية", "Home")}>
          <NexoraLogo variant="light" />
        </Link>
        <Link href="/docs" className={link}>{t("الشرح", "Docs")}</Link>
        <a href={GITHUB_URL} className={`hidden sm:block ${link}`}>GitHub</a>
        <LangSwitch />
        <ButtonLink href="/dashboard" size="sm">{t("دخول", "Sign in")}</ButtonLink>
      </nav>
    </header>
  );
}

export async function SiteFooter() {
  const { t } = await getLang();
  const link = "hover:text-ink hover:underline";
  return (
    <footer className="mx-auto mt-8 flex w-[min(75rem,calc(100%-1.5rem))] flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 pb-10 pt-6 text-sm text-subtle">
      <p>
        {t("تطوير ", "Built by ")}
        <a href={NEXORA_URL} className="font-bold text-ink hover:underline">
          {t("نكسورا", "Nexora")}
        </a>
        {t(". InstaPay علامة تجارية لأصحابها.", ". InstaPay is a trademark of its owner.")}
      </p>
      <nav aria-label={t("روابط", "Links")} className="flex flex-wrap gap-x-6 gap-y-2">
        <Link href="/docs" className={link}>{t("الشرح", "Docs")}</Link>
        <Link href="/docs/security" className={link}>{t("الأمان والبيانات", "Security and data")}</Link>
        <a href={GITHUB_URL} className={link}>GitHub</a>
        {isHosted() && <Link href="/signup" className={link}>{t("اطلب حساب", "Request access")}</Link>}
      </nav>
    </footer>
  );
}

export function CenteredPage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-4 py-8">
      <div className="w-full max-w-md rounded-panel bg-white p-6 shadow-panel ring-1 ring-ink/5 sm:p-9">
        {children}
      </div>
      <LangSwitch />
    </main>
  );
}
