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

/**
 * Metadata for a sign-in or sign-up page: canonical URL and full share tags, like public pages.
 * Pass `index: false` for pages that must stay out of search (e.g. password reset links).
 */
export function authPageMetadata({
  path,
  title,
  description,
  index = true,
}: {
  path: string;
  title: string;
  description: string;
  index?: boolean;
}): Metadata {
  return {
    title,
    description,
    ...(index ? {} : { robots: { index: false } }),
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: "CrawlSite.si", locale: "en_US", url: path, title, description, images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", site: X_HANDLE, creator: X_HANDLE, title, description, images: [SHARE_IMAGE] },
  };
}

/** JSON-LD for a sign-in or sign-up page, tied to the site's Organization and WebSite nodes. */
export function authPageJsonLd(base: string, path: string, name: string, description: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${base}${path}#webpage`,
    name,
    description,
    url: `${base}${path}`,
    inLanguage: "en",
    isPartOf: { "@id": `${base}/#website` },
    publisher: { "@id": `${base}/#organization` },
  };
}
