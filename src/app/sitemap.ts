import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";
import { SITE_PAGES } from "@/lib/site-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = appUrl();
  return SITE_PAGES.map((page) => ({
    url: `${base}${page.path}`,
    lastModified: page.updated,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}
