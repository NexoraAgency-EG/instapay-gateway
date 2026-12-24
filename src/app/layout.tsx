import type { Metadata, Viewport } from "next";
import "@fontsource-variable/cairo";
import "@fontsource-variable/nunito";
import "@fontsource-variable/playfair-display";
import "./globals.css";
import { LangProvider } from "@/components/LangProvider";
import { getLang } from "@/lib/lang-server";
import { siteUrl } from "@/lib/site";

export const viewport: Viewport = { themeColor: "#f5f7fb" };

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  const title = t("بوابة InstaPay من نكسورا", "InstaPay Gateway by Nexora");
  const description = t(
    "استقبل تحويلات InstaPay على حسابك مباشرة، والأوردر يتأكد لوحده من رسالة البنك.",
    "Take InstaPay transfers straight into your own account and let the bank message confirm the order."
  );
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: title, template: `%s | ${title}` },
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image" },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang } = await getLang();
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <body className="antialiased">
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
