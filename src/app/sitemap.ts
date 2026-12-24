import type { MetadataRoute } from "next";
import { DOC_SLUGS } from "@/lib/docs";
import { isHosted } from "@/lib/mode";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", ...(isHosted() ? ["/signup"] : []), ...DOC_SLUGS.map((slug) => `/docs/${slug}`)];
  return paths.map((path) => ({ url: siteUrl() + path }));
}
