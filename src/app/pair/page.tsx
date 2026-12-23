"use client";

import { useEffect, useState } from "react";
import { NexoraLogo } from "@/components/BrandLogos";
import { LangSwitch, useLang } from "@/components/LangProvider";
import { CopyButton, buttonClass } from "@/components/ui";

const APP_PACKAGE = "com.nexora.gatewaylistener";

export default function PairPage() {
  const { t } = useLang();
  const [links, setLinks] = useState<{ app: string; manual: string } | null>(null);

  useEffect(() => {
    const code = window.location.hash.slice(1);
    if (!/^[a-f0-9]{32}$/.test(code)) return;
    const { origin } = window.location;
    setLinks({
      app: `intent://pair?u=${encodeURIComponent(origin)}&c=${code}#Intent;scheme=ipgpair;package=${APP_PACKAGE};end`,
      manual: `${origin}/pair#${code}`,
    });
  }, []);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-4 py-8">
      <div className="w-full max-w-md rounded-panel bg-white p-6 shadow-panel ring-1 ring-ink/5 sm:p-9">
        <NexoraLogo />
        <h1 className="mt-7 text-2xl">{t("اربط الموبايل بالبوابة", "Connect this phone")}</h1>
        {links ? (
          <>
            <p className="mt-3 text-muted">
              {t(
                "كمّل من موبايل الأندرويد اللي بتوصل عليه رسائل البنك، بعد ما تثبّت التطبيق.",
                "Continue on the Android phone that receives your bank messages, after installing the app."
              )}
            </p>
            <a href={links.app} className={`${buttonClass({ size: "lg" })} mt-6 w-full`}>
              {t("افتح التطبيق واربط", "Open the app and connect")}
            </a>
            <div className="mt-6 rounded-field bg-soft p-4">
              <p className="text-sm text-muted">
                {t("التطبيق مافتحش؟ انسخ الرابط والصقه جواه:", "App did not open? Copy this link and paste it there:")}
              </p>
              <code dir="ltr" className="my-2 block select-all break-all text-left font-mono text-xs">{links.manual}</code>
              <CopyButton text={links.manual} label={t("نسخ الرابط", "Copy link")} className="bg-white text-brand ring-1 ring-line" />
            </div>
          </>
        ) : (
          <p className="mt-3 text-muted">
            {t(
              "الرابط ناقص. اعمل كود جديد من لوحة التحكم وصوّره بكاميرا الموبايل.",
              "This link is incomplete. Make a new code in the dashboard and scan it with the phone’s camera."
            )}
          </p>
        )}
      </div>
      <LangSwitch />
    </main>
  );
}
