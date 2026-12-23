import { notFound } from "next/navigation";
import { InstaPayLogo } from "@/components/BrandLogos";
import { CenteredPage } from "@/components/Shell";
import { prisma } from "@/lib/db";
import { getActiveSettings } from "@/lib/merchants";
import { formatEgp } from "@/lib/money";
import { getLang } from "@/lib/lang-server";
import { BuyForm } from "./BuyForm";

export default async function BuyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { lang } = await getLang();
  const button = await prisma.payButton.findUnique({ where: { id } });
  const settings = button?.isActive ? await getActiveSettings(button.merchantId) : null;
  if (!button || !settings) notFound();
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
