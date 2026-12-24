import type { Metadata } from "next";
import { X_HANDLE } from "./constants";
import { sitePage } from "./site-pages";

const SHARE_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "CrawlSite.si: Rank on Google. Get cited by AI.",
};

/**
 * Metadata for a public page. Next.js replaces (doesn't merge) a parent's
 * `openGraph`, `twitter` and `alternates`, so each page needs the complete set.
 */
export function pageMetadata(path: string): Metadata {
  const { title, description } = sitePage(path);
  return {
    // The homepage title already contains the brand, so it skips the template.
    title: path === "/" ? { absolute: title } : title,
    description,
    alternates: {
      canonical: path,
      languages: { en: path, "x-default": path },
      types: { "application/rss+xml": [{ url: "/feed.xml", title: "CrawlSite.si" }] },
    },
    openGraph: { type: "website", siteName: "CrawlSite.si", locale: "en_US", url: path, title, description, images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", site: X_HANDLE, creator: X_HANDLE, title, description, images: [SHARE_IMAGE] },
  };
}
