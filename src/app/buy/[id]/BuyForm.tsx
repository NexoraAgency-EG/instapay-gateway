"use client";

import { useState } from "react";
import { useLang } from "@/components/LangProvider";
import { Button, Field, Form, Notice } from "@/components/ui";
import { api, localize } from "@/lib/client";

export function BuyForm({ id }: { id: string }) {
  const { lang, t } = useLang();
  const [error, setError] = useState<string | null>(null);

  const start = async (form: FormData) => {
    setError(null);
    const res = await api<{ checkoutPath: string }>(`/api/buttons/${id}`, {
      method: "POST",
      body: Object.fromEntries(form),
    });
    if (!res.ok) return setError(localize(res.error, lang));
    window.location.assign(res.data.checkoutPath);
    await new Promise((resolve) => setTimeout(resolve, 8000));
  };

  return (
    <Form onSubmit={start} className="mt-7 space-y-4">
      <Field required name="name" label={t("الاسم", "Name")} autoComplete="name" maxLength={100} />
      <Field required ltr name="phone" type="tel" label={t("رقم الموبايل", "Mobile number")} autoComplete="tel" maxLength={30} />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button type="submit" size="lg" className="w-full">{t("كمّل للدفع", "Continue to payment")}</Button>
    </Form>
  );
}
