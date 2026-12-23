"use client";

import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/components/LangProvider";
import { Button, ButtonLink, Field, Form, Notice } from "@/components/ui";
import { api, localize } from "@/lib/client";

export function SignupForm() {
  const { lang, t } = useLang();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (form: FormData) => {
    setError(null);
    const res = await api("/api/signup", { method: "POST", body: Object.fromEntries(form) });
    if (res.ok) return setDone(true);
    const known: Record<string, string> = {
      INVALID: t(
        "راجع البيانات. لازم اسم النشاط واسمك ورقم موبايل وإيميل صحيح.",
        "Check the details. A business name, your name, a phone number and a valid email are needed."
      ),
      PASSWORD: t("كلمة السر لازم تكون 10 حروف أو أكتر.", "The password must be at least 10 characters."),
      BUSY: t("طلبات كتير دلوقتي. جرّب بعد شوية.", "Too many requests right now. Try again later."),
    };
    setError(known[res.code ?? ""] ?? localize(res.error, lang));
  };

  if (done) {
    return (
      <div role="status">
        <h1 className="mt-7 text-2xl">{t("طلبك وصل", "We have your request")}</h1>
        <p className="mt-3 text-muted">
          {t(
            "فريق نكسورا هيراجعه ويتواصل معاك على الموبايل. بعد الموافقة ادخل بنفس الإيميل وكلمة السر.",
            "Nexora will review it and contact you by phone. Once approved, sign in with the same email and password."
          )}
        </p>
        <ButtonLink href="/docs/start" variant="secondary" className="mt-7 w-full">
          {t("شوف هتبدأ إزاي", "See how to get started")}
        </ButtonLink>
      </div>
    );
  }

  return (
    <>
      <h1 className="mt-7 text-2xl">{t("اطلب حساب", "Request access")}</h1>
      <p className="mb-6 mt-2 text-muted">
        {t(
          "الفلوس بتوصل حسابك مباشرة. الحساب بيشتغل بعد موافقة نكسورا.",
          "Money goes straight to your account. Accounts start after Nexora approves them."
        )}
      </p>
      <Form onSubmit={submit} className="space-y-4">
        <Field required name="name" label={t("اسم النشاط أو المتجر", "Business or store name")} autoComplete="organization" maxLength={100} />
        <Field required name="contactName" label={t("اسمك", "Your name")} autoComplete="name" maxLength={100} />
        <Field required ltr name="phone" type="tel" label={t("رقم الموبايل (واتساب)", "Mobile number (WhatsApp)")} autoComplete="tel" maxLength={30} />
        <Field required ltr name="email" type="email" label={t("الإيميل", "Email")} autoComplete="email" maxLength={200} />
        <Field required ltr name="password" type="password" label={t("كلمة السر", "Password")} hint={t("10 حروف أو أكتر", "At least 10 characters")} autoComplete="new-password" minLength={10} maxLength={72} />
        <Field label={t("هتستخدمها في إيه؟ (اختياري)", "What will you use it for? (optional)")}>
          {(props) => <textarea {...props} name="about" rows={3} maxLength={1000} />}
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" size="lg" className="w-full">{t("ابعت الطلب", "Send request")}</Button>
      </Form>
      <p className="mt-5 text-center text-sm text-muted">
        {t("عندك حساب؟ ", "Have an account? ")}
        <Link href="/dashboard" className="font-bold text-brand hover:underline">{t("سجّل الدخول", "Sign in")}</Link>
      </p>
    </>
  );
}
