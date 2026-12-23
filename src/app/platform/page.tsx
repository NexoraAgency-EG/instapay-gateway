import { notFound } from "next/navigation";
import { isHosted } from "@/lib/mode";
import { PlatformConsole } from "./PlatformConsole";

export const dynamic = "force-dynamic";

export default function PlatformPage() {
  if (!isHosted()) notFound();
  return <PlatformConsole />;
}
