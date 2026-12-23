"use client";

import { useLang } from "@/components/LangProvider";
import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useLang();
  return (
    <main className="flex min-h-dvh items-center justify-center p-5">
      <div className="w-full max-w-md rounded-panel bg-white p-9 shadow-panel">
        <h1 className="text-2xl">{t("الصفحة مش بتفتح", "This page did not load")}</h1>
        <p className="mt-3 text-muted">
          {t("جرّب تاني. بياناتك زي ما هي.", "Try again. Your data is not affected.")}
        </p>
        <Button className="mt-7 w-full" onClick={reset}>{t("جرّب تاني", "Try again")}</Button>
      </div>
    </main>
  );
}
