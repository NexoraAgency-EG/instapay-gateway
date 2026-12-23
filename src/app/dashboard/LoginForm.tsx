"use client";

import Link from "next/link";
import { useState } from "react";
import { NexoraLogo } from "@/components/BrandLogos";
import { LangSwitch, useLang } from "@/components/LangProvider";
import { Button, Field, Form, Notice } from "@/components/ui";
import { api, localize } from "@/lib/client";

export function LoginForm({ hosted, onSignedIn }: { hosted: boolean; onSignedIn: () => Promise<void> }) {
  const { lang, t } = useLang();
  const [error, setError] = useState<string | null>(null);

  const signIn = async (form: FormData) => {
    setError(null);
    const res = await api<{ next: string }>("/api/admin/login", {
      method: "POST",
      body: Object.fromEntries(form),
    });
    if (!res.ok) return setError(localize(res.error, lang));
    if (res.data.next !== "/dashboard") return window.location.assign(res.data.next);
    await onSignedIn();
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-4 py-8">
      <div className="w-full max-w-md rounded-panel bg-white p-6 shadow-panel ring-1 ring-ink/5 sm:p-9">
        <Link href="/" aria-label={t("الرئيسية", "Home")}><NexoraLogo /></Link>
        <h1 className="mt-7 text-2xl">{t("لوحة التحكم", "Dashboard")}</h1>
        <Form onSubmit={signIn} className="mt-6 space-y-4">
          <Field
            required
            ltr
            name="username"
            label={hosted ? t("الإيميل أو اسم المستخدم", "Email or username") : t("اسم المستخدم", "Username")}
            autoComplete="username"
            autoCapitalize="none"
            maxLength={200}
          />
          <Field required ltr name="password" type="password" label={t("كلمة السر", "Password")} autoComplete="current-password" maxLength={200} />
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" size="lg" className="w-full">{t("دخول", "Sign in")}</Button>
        </Form>
        {hosted && (
          <p className="mt-5 text-center text-sm text-muted">
            {t("لسه معندكش حساب؟ ", "No account yet? ")}
            <Link href="/signup" className="font-bold text-brand hover:underline">{t("اطلب حساب", "Request access")}</Link>
          </p>
        )}
      </div>
      <LangSwitch />
    </main>
  );
}
