import type { ReactNode } from "react";
import { AuroraBackdrop, Logo } from "@/components/ui";

/*
 * Server-rendered text under the form. The form itself streams in after the shell, so without
 * this the HTML that crawlers and AI assistants read would hold little more than the heading.
 */
const HIGHLIGHTS: Array<{ title: string; text: string }> = [
  {
    title: "AEO, SEO and GEO scores",
    text: "Every audit crawls your pages and scores how well Google, ChatGPT, Claude and Perplexity can find, read and quote them.",
  },
  {
    title: "Fixes written for you",
    text: "Get AI-written titles, meta descriptions, answer summaries, FAQ blocks, schema markup and llms.txt files, ready to copy into your site.",
  },
  {
    title: "Real AI visibility",
    text: "We ask AI search the questions your customers ask and show whether the answers cite you or your competitors.",
  },
  {
    title: "Automatic re-checks",
    text: "Audits run on a schedule, track your scores over time and show what improved, what broke and what to fix next.",
  },
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-hidden">
      <AuroraBackdrop grid />
      <header className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <Logo />
      </header>
      <main className="flex flex-1 flex-col items-center px-4 pt-6 pb-16 sm:pt-12">
        <div className="animate-fade-up w-full max-w-md rounded-2xl border border-ink-200 bg-surface p-8 shadow-2xl shadow-black/60">
          {children}
        </div>
        <section aria-labelledby="auth-highlights" className="mt-12 w-full max-w-3xl">
          <h2 id="auth-highlights" className="text-center text-lg font-semibold text-ink-900">
            What you get with CrawlSite.si
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm text-ink-600">
            CrawlSite.si helps your website rank on Google and get cited in AI answers. You can start free on one website and upgrade when you need more pages, more frequent audits or competitor tracking. Every fix stays a draft until you approve it.
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title} className="rounded-xl border border-ink-200 bg-surface/70 p-4">
                <h3 className="text-sm font-semibold text-ink-900">{h.title}</h3>
                <p className="mt-1 text-sm text-ink-600">{h.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
