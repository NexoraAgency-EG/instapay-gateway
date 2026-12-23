"use client";

import { useLang } from "@/components/LangProvider";
import { Button, Field, Form, Panel } from "@/components/ui";
import type { TabProps } from "./types";

export function PasswordCard({ send, notify }: TabProps) {
  const { t } = useLang();
  const save = async (form: FormData, element: HTMLFormElement) => {
    if (!(await send("/api/admin/password", "POST", Object.fromEntries(form)))) return;
    element.reset();
    notify(t("كلمة السر اتغيرت، والأجهزة التانية خرجت.", "Password changed. Other devices were signed out."));
  };
  return (
    <Panel>
      <h2 className="text-xl">{t("كلمة السر", "Password")}</h2>
      <Form onSubmit={save} className="mt-5 grid items-start gap-4 sm:grid-cols-2">
        <Field required ltr name="current" type="password" label={t("كلمة السر الحالية", "Current password")} autoComplete="current-password" maxLength={200} />
        <Field required ltr name="next" type="password" label={t("كلمة السر الجديدة", "New password")} hint={t("10 حروف أو أكتر", "At least 10 characters")} autoComplete="new-password" minLength={10} maxLength={72} />
        <Button type="submit" variant="secondary" className="justify-self-start">{t("غيّر كلمة السر", "Change password")}</Button>
      </Form>
    </Panel>
  );
}
