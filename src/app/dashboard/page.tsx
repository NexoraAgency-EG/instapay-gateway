import type { Metadata } from "next";
import { getLang } from "@/lib/lang-server";
import { isHosted } from "@/lib/mode";
import { Dashboard } from "./Dashboard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  return { title: t("لوحة التحكم", "Dashboard"), robots: { index: false } };
}

export default function DashboardPage() {
  return <Dashboard hosted={isHosted()} />;
}
