import type { ReactNode } from "react";
import { appUrl } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { sitePage } from "@/lib/site-pages";
import { JsonLd } from "../ui";

/** Pass `path` to show when the page was last updated (the date lives in SITE_PAGES). */
export function ProsePage({ title, path, children }: { title: string; path?: string; children: ReactNode }) {
  const page = path ? sitePage(path) : null;
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-4xl font-bold tracking-tight text-ink-900">{title}</h1>
      {page && (
        <>
          <p className="mt-2 text-sm text-ink-500">
            Last updated: <time dateTime={page.updated}>{formatDate(page.updated)}</time>
          </p>
          <JsonLd
            data={{
              "@context": "https://schema.org",
              "@type": "WebPage",
              name: page.title,
              url: `${appUrl()}${page.path}`,
              dateModified: page.updated,
              inLanguage: "en",
              publisher: { "@id": `${appUrl()}/#organization` },
            }}
          />
        </>
      )}
      <div className="mt-10 space-y-6 text-[15px] leading-7 text-ink-700 [&_a]:font-medium [&_a]:text-aurora-600 [&_code]:rounded [&_code]:bg-ink-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink-900 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
        {children}
      </div>
    </article>
  );
}
