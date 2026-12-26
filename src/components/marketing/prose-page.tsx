import type { ReactNode } from "react";
import Link from "next/link";
import { appUrl } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { sitePage } from "@/lib/site-pages";
import { JsonLd } from "../ui";

type SchemaType = "WebPage" | "AboutPage" | "ContactPage" | "Article";

/**
 * A text page. Pass `path` to show when it was last updated (the date lives in SITE_PAGES) and to
 * emit its JSON-LD; `schemaType` picks the schema.org type. Nested paths get breadcrumbs.
 */
export function ProsePage({
  title,
  path,
  schemaType = "WebPage",
  published,
  breadcrumb,
  children,
}: {
  title: string;
  path?: string;
  schemaType?: SchemaType;
  /** First publication date (YYYY-MM-DD), for articles. */
  published?: string;
  /** Parent page for the breadcrumb trail, e.g. { name: "Guides", path: "/guides" }. */
  breadcrumb?: { name: string; path: string };
  children: ReactNode;
}) {
  const page = path ? sitePage(path) : null;
  const base = appUrl();
  const org = { "@id": `${base}/#organization` };
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      {breadcrumb && (
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-500">
          <Link href="/" className="hover:text-ink-800">
            Home
          </Link>{" "}
          /{" "}
          <Link href={breadcrumb.path} className="hover:text-ink-800">
            {breadcrumb.name}
          </Link>
        </nav>
      )}
      <h1 className="text-4xl font-bold tracking-tight text-ink-900">{title}</h1>
      {page && (
        <>
          <p className="mt-2 text-sm text-ink-500">
            {schemaType === "Article" ? "By the CrawlSite.si team · " : ""}
            {published && published !== page.updated && (
              <>
                Published <time dateTime={published}>{formatDate(published)}</time> ·{" "}
              </>
            )}
            Last updated: <time dateTime={page.updated}>{formatDate(page.updated)}</time>
          </p>
          <JsonLd
            data={{
              "@context": "https://schema.org",
              "@graph": [
                schemaType === "Article"
                  ? {
                      "@type": "Article",
                      headline: title,
                      description: page.description,
                      url: `${base}${page.path}`,
                      mainEntityOfPage: `${base}${page.path}`,
                      image: `${base}/og-image.png`,
                      datePublished: published ?? page.updated,
                      dateModified: page.updated,
                      inLanguage: "en",
                      author: { "@type": "Organization", name: "CrawlSite.si", url: `${base}/` },
                      publisher: org,
                    }
                  : {
                      "@type": schemaType,
                      name: page.title,
                      description: page.description,
                      url: `${base}${page.path}`,
                      dateModified: page.updated,
                      inLanguage: "en",
                      publisher: org,
                      isPartOf: { "@id": `${base}/#website` },
                      ...(schemaType === "AboutPage" || schemaType === "ContactPage" ? { about: org } : {}),
                    },
                ...(breadcrumb
                  ? [
                      {
                        "@type": "BreadcrumbList",
                        itemListElement: [
                          { "@type": "ListItem", position: 1, name: "Home", item: `${base}/` },
                          { "@type": "ListItem", position: 2, name: breadcrumb.name, item: `${base}${breadcrumb.path}` },
                          { "@type": "ListItem", position: 3, name: title, item: `${base}${page.path}` },
                        ],
                      },
                    ]
                  : []),
              ],
            }}
          />
        </>
      )}
      <div className="mt-10 space-y-6 text-[15px] leading-7 text-ink-700 [&_a]:font-medium [&_a]:text-aurora-600 [&_code]:rounded [&_code]:bg-ink-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink-900 [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-ink-900 [&_li]:ml-5 [&_li]:list-disc [&_ol>li]:list-decimal [&_ol]:space-y-2 [&_ul]:space-y-2 [&_table]:w-full [&_table]:text-left [&_table]:text-sm [&_td]:border-b [&_td]:border-ink-200 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:border-b [&_th]:border-ink-300 [&_th]:py-2 [&_th]:pr-4 [&_th]:font-semibold [&_th]:text-ink-900">
        {children}
      </div>
    </article>
  );
}
