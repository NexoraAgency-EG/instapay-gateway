import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLang } from "@/lib/lang-server";
import { isHosted } from "@/lib/mode";
import { PlatformConsole } from "./PlatformConsole";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  return { title: t("التجار", "Merchants"), robots: { index: false } };
}

export default function PlatformPage() {
  if (!isHosted()) notFound();
  return <PlatformConsole />;
}
