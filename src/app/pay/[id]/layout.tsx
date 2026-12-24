import type { Metadata } from "next";
import { getLang } from "@/lib/lang-server";
import { merchantNameForPayment } from "@/lib/merchants";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await getLang();
  const name = await merchantNameForPayment((await params).id);
  const title = name ? t(`ادفع لـ${name}`, `Pay ${name}`) : t("صفحة دفع", "Payment page");
  const description = t("حوّل بـInstaPay من موبايلك.", "Pay by InstaPay from your phone.");
  return { title: { absolute: title }, description, openGraph: { title, description }, robots: { index: false } };
}

export default function PayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
