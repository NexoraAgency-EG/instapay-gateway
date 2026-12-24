import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { InstaPayLogo } from "@/components/BrandLogos";
import { CenteredPage } from "@/components/Shell";
import { prisma } from "@/lib/db";
import { getActiveSettings } from "@/lib/merchants";
import { formatEgp } from "@/lib/money";
import { getLang } from "@/lib/lang-server";
import { BuyForm } from "./BuyForm";

type Props = { params: Promise<{ id: string }> };

const findButton = cache(async (id: string) => {
  const button = await prisma.payButton.findUnique({ where: { id } });
  const settings = button?.isActive ? await getActiveSettings(button.merchantId) : null;
  return button && settings ? { button, settings } : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await getLang();
  const found = await findButton((await params).id);
  if (!found) return {};
  const title = `${found.button.title} | ${found.settings.merchantName}`;
  const description = formatEgp(found.button.amountPiasters, lang);
  return { title: { absolute: title }, description, openGraph: { title, description }, robots: { index: false } };
}

export default async function BuyPage({ params }: Props) {
  const { lang } = await getLang();
  const found = await findButton((await params).id);
  if (!found) notFound();
  const { button, settings } = found;
  return (
    <CenteredPage>
      <InstaPayLogo />
      <p dir="auto" className="mt-6 font-bold text-muted">{settings.merchantName}</p>
      <h1 dir="auto" className="text-2xl">{button.title}</h1>
      <p className="mt-2 font-latin text-4xl font-extrabold text-brand">{formatEgp(button.amountPiasters, lang)}</p>
      <BuyForm id={button.id} />
    </CenteredPage>
  );
}
