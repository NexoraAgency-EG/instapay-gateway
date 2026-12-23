import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NexoraLogo } from "@/components/BrandLogos";
import { CenteredPage } from "@/components/Shell";
import { getLang } from "@/lib/lang-server";
import { isHosted } from "@/lib/mode";
import { SignupForm } from "./SignupForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  return { title: t("اطلب حساب", "Request access") };
}

export default function SignupPage() {
  if (!isHosted()) notFound();
  return (
    <CenteredPage>
      <NexoraLogo />
      <SignupForm />
    </CenteredPage>
  );
}
