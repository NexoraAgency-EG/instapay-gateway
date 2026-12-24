"use client";

import { Check } from "lucide-react";
import { useLang } from "@/components/LangProvider";
import { Button, ButtonLink, Panel } from "@/components/ui";
import type { Overview } from "./types";

export function SetupSteps({ data, onCreateLink }: { data: Overview; onCreateLink: () => void }) {
  const { t } = useLang();
  const hasAddress = Boolean(data.settings.ipaAddress);

  const steps = [
    {
      done: hasAddress,
      title: t("اكتب عنوان InstaPay بتاعك", "Add your InstaPay address"),
      text: t("العملاء بيحوّلوا عليه مباشرة، فراجعه حرف حرف.", "Customers transfer straight to it, so check every letter."),
      action: <ButtonLink size="sm" href="#settings">{t("افتح الإعدادات", "Open settings")}</ButtonLink>,
    },
    {
      done: data.devices.length > 0,
      title: t("اربط موبايل البنك (اختياري)", "Connect the bank’s phone (optional)"),
      text: t("بيخلّي الدفع يتأكد لوحده. من غيره هتوافق بنفسك.", "Payments then confirm by themselves. Without it, you approve them."),
      action: <ButtonLink size="sm" variant="secondary" href="#connect">{t("اربط الموبايل", "Connect phone")}</ButtonLink>,
    },
    {
      done: data.stats.paidCount > 0,
      title: t("جرّب بتحويل صغير", "Try a small transfer"),
      text: t("اعمل رابط دفع، وحوّل عليه من حساب تاني، وأكّده من المدفوعات.", "Create a payment link, pay it from another account, then confirm it under Payments."),
      action: hasAddress && <Button size="sm" variant="secondary" onClick={onCreateLink}>{t("اعمل رابط دفع", "Create a link")}</Button>,
    },
  ];

  return (
    <Panel>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-xl">{t("جهّز حسابك", "Set up your account")}</h2>
        <a href="/docs/start" className="text-sm font-bold text-brand hover:underline">{t("الشرح بالتفصيل", "Full guide")}</a>
      </div>
      <ol className="mt-3 divide-y divide-line">
        {steps.map((step, i) => (
          <li key={step.title} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
            <span
              aria-hidden
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-latin font-extrabold ${
                step.done ? "bg-good-tint text-good" : "bg-brand-tint text-brand"
              }`}
            >
              {step.done ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-bold">
                {step.title}
                {step.done && <span className="sr-only"> {t("(تم)", "(done)")}</span>}
              </p>
              {!step.done && <p className="text-sm text-muted">{step.text}</p>}
            </div>
            {!step.done && step.action && <div className="max-sm:w-full max-sm:ps-13">{step.action}</div>}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
