"use client";

import { useEffect, useState } from "react";
import { NexoraLogo } from "@/components/BrandLogos";

const APP_PACKAGE = "com.nexora.gatewaylistener";

/** Opened by the phone's camera from the dashboard QR; hands the code to the app. */
export default function PairPage() {
  const [link, setLink] = useState<string | null>(null);
  const [manual, setManual] = useState("");

  useEffect(() => {
    const code = window.location.hash.slice(1);
    if (!/^[a-f0-9]{32}$/.test(code)) return;
    const query = `u=${encodeURIComponent(window.location.origin)}&c=${code}`;
    setLink(`intent://pair?${query}#Intent;scheme=ipgpair;package=${APP_PACKAGE};end`);
    setManual(`${window.location.origin}/pair#${code}`);
  }, []);

  return (
    <main
      dir="rtl"
      lang="ar"
      className="flex min-h-screen items-center justify-center bg-slate-50 p-5"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
        <div className="flex justify-center">
          <NexoraLogo variant="light" />
        </div>
        <h1 className="mt-5 text-lg font-bold text-slate-900">ربط الموبايل بالبوابة</h1>
        {link ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              افتح الصفحة دي على موبايل الأندرويد اللي بتوصل عليه رسائل البنك.
            </p>
            <a
              href={link}
              className="mt-5 block rounded-xl bg-violet-600 py-3 text-sm font-bold text-white hover:bg-violet-500"
            >
              افتح التطبيق واربط
            </a>
            <p className="mt-5 text-xs text-slate-500">
              لو الزرار مافتحش التطبيق، ثبّته الأول، أو انسخ الرابط ده والصقه جواه:
            </p>
            <code
              dir="ltr"
              className="mt-2 block select-all break-all rounded-lg bg-slate-100 p-3 text-left text-[11px] text-slate-700"
            >
              {manual}
            </code>
          </>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            الرابط ناقص. اعمل كود جديد من لوحة التحكم وصوّره بكاميرا الموبايل.
          </p>
        )}
      </div>
    </main>
  );
}
