import { AGENCY_TIERS, CREDIT_COSTS, CREDIT_PACKS } from "@/lib/agency-plans";
import { AGENCY_TIER_IDS } from "@/lib/constants";
import { agencyPlansOnSale } from "@/lib/dodo";
import { customDomainsAvailable } from "@/lib/vercel";

interface FaqItem {
  question: string;
  answer: string;
}

const tiers = AGENCY_TIER_IDS.map((id) => AGENCY_TIERS[id]);
const { credits_25: smallPack, credits_100: bigPack } = CREDIT_PACKS;

/** Shown with the agency plans on the pricing page. */
export const AGENCY_FAQ_ITEMS: FaqItem[] = [
  {
    question: "What do credits pay for?",
    answer: `An audit costs ${CREDIT_COSTS.audit} credit, a GitHub pull request with fixes costs ${CREDIT_COSTS.pull_request}, and an AI page fix costs ${CREDIT_COSTS.page_fix}. Fix suggestions written during an audit are included in it. If something fails, its credits come back automatically.`,
  },
  {
    question: "What happens when I run out of credits?",
    answer: `New audits and fixes can't start until you have credits again. Scheduled audits wait and then run, and everything already in your dashboard stays available. Top up with ${smallPack.credits} credits for $${smallPack.price} or ${bigPack.credits} for $${bigPack.price}, move to a bigger plan, or wait for next month's credits.`,
  },
  {
    question: "Do credits roll over?",
    answer:
      "Monthly credits don't: unused ones expire when your next billing month starts. Top-up credits don't expire, and monthly credits are always used first. You need an active agency plan to use either.",
  },
  {
    question: "Can I change my agency plan later?",
    answer:
      "Yes. An upgrade starts right away with a new billing month and the bigger plan's full credits, and the unused part of what you paid is taken off the price. A downgrade starts at your next renewal.",
  },
  {
    question: "What do my clients see?",
    answer: `Each client gets a private report link that opens without an account: score trends, AI answers, Google positions and website health. On ${AGENCY_TIERS.agency_scale.name}, reports carry your own name, logo and color${customDomainsAvailable() ? ", can use your own domain," : ""} and don't mention CrawlSite.si. On the other plans they say "Prepared by" your agency with CrawlSite.si.`,
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "What is AEO (Answer Engine Optimization)?",
    answer:
      "AEO is the practice of making your website easy for AI assistants such as ChatGPT, Perplexity, Claude, Gemini and Google AI Overviews to read, understand and cite. It covers crawler access, structured data, clear answer-first content and accurate metadata.",
  },
  {
    question: "What's the difference between AEO, SEO and GEO?",
    answer:
      "SEO (Search Engine Optimization) gets your pages crawled, indexed and ranked by Google and Bing: sitemaps, canonicals, titles, descriptions, headings, speed, HTTPS and mobile. AEO (Answer Engine Optimization) makes sure AI assistants can reach your site and pull a direct answer from it. GEO (Generative Engine Optimization) makes your content trustworthy and quotable enough for ChatGPT, Perplexity, Gemini and AI Overviews to cite: statistics, sources, author and date signals, lists and a clearly defined brand. CrawlSite.si scores all three separately in every audit.",
  },
  {
    question: "Do I still need a separate SEO tool?",
    answer:
      "For most sites, no. Every CrawlSite.si audit includes a full technical and on-page SEO report with its own score, plus AI-written titles and meta descriptions. If you need keyword rank tracking or backlink research, a dedicated tool still helps; CrawlSite.si focuses on everything you can fix on your own site.",
  },
  {
    question: "What happens after I subscribe?",
    answer:
      "You enter your website address and check out. As soon as the payment is confirmed, our crawler starts auditing your site. Your first report, including AI-written fixes, is usually ready within 5 to 15 minutes depending on the size of your site. After that, audits run automatically on your plan's schedule.",
  },
  {
    question: "Does CrawlSite.si change my website?",
    answer:
      "Not without you. Every fix is a ready-to-paste suggestion (titles, descriptions, robots.txt, llms.txt and schema markup) that you or your developer review and publish. If you connect GitHub, CrawlSite.si can also open pull requests with the fixes, but only you can merge them.",
  },
  {
    question: "Does it work with WordPress, Shopify, Webflow or custom sites?",
    answer:
      "Yes. CrawlSite.si reads your public website the same way AI crawlers do, so it works with any platform or framework.",
  },
  {
    question: "Can I cancel at any time?",
    answer:
      "Yes. Cancel from your dashboard in one click. Your plan stays active until the end of the current billing period and you keep access to your reports.",
  },
  {
    question: "Can I pay yearly?",
    answer:
      "Yes. Starter, Growth and Pro can be billed yearly for the price of 10 months, so you get 2 months free. If you cancel a yearly plan, it stays active until the end of the year you paid for.",
  },
  {
    question: "How are payments handled?",
    answer:
      "Payments are processed securely by Dodo Payments, our merchant of record, which also handles sales tax, VAT and invoices. We never see or store your card details.",
  },
  {
    question: "I have more than one website. How does pricing work?",
    answer:
      "Free and Starter cover one website, Growth covers 2 websites, Pro covers 3, all on one subscription. Need more? Add as many websites as you like to your account, each with the plan that fits it.",
  },
  {
    question: "Do you have a plan for agencies?",
    answer: `${agencyPlansOnSale() ? "Yes." : "Agency plans are launching soon."} One subscription covers your clients' websites: ${tiers
      .map((t) => `${t.maxSites === null ? "unlimited websites" : `up to ${t.maxSites}`} for $${t.priceMonthly} a month`)
      .join(", ")}. Each includes monthly credits for audits and fixes, a dashboard for all clients and a private report link per client. ${AGENCY_TIERS.agency_scale.name} adds white-label reports with your own logo.`,
  },
];

export function Faq({ items = FAQ_ITEMS }: { items?: FaqItem[] }) {
  return (
    <div className="divide-y divide-ink-200 rounded-2xl border border-ink-200 bg-surface">
      {items.map((item) => (
        <details key={item.question} className="group px-6 py-5 transition-colors open:bg-aurora-50/40 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
            <h3 className="text-base font-semibold text-ink-900">{item.question}</h3>
            <span className="text-xl leading-none text-ink-400 transition duration-300 group-open:rotate-45 group-open:text-aurora-600" aria-hidden="true">
              +
            </span>
          </summary>
          <p className="mt-3 animate-fade-up text-sm leading-relaxed text-ink-600">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}

export function faqJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}
