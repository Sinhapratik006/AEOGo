import Link from "next/link";
import { Fragment } from "react";
import { ProsePage } from "@/components/marketing/prose-page";
import { JsonLd } from "@/components/ui";
import { CREDIT_COSTS } from "@/lib/agency-plans";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/terms");

const FAQ = [
  {
    question: "What does CrawlSite.si do?",
    answer:
      "CrawlSite.si is an automated Answer Engine Optimization service. It crawls the public pages of websites you add to your account, reports issues that affect how AI answer engines read your site, and generates suggested fixes that you review yourself.",
  },
  {
    question: "Does CrawlSite.si change my website automatically?",
    answer:
      "No. Suggestions are drafts for you to review. If you connect GitHub, CrawlSite.si can open pull requests with fixes, but it can't merge them: nothing on your website changes until you do. Because AI-generated content can contain mistakes, the terms ask you to review every suggestion before publishing it.",
  },
  {
    question: "Can CrawlSite.si guarantee that ChatGPT or Perplexity will cite my site?",
    answer:
      'No. The terms say search and AI engines decide independently what to show, so CrawlSite.si cannot guarantee rankings, citations or traffic. The service is provided "as is" without warranties of any kind.',
  },
  {
    question: "How does billing and cancellation work?",
    answer:
      "Plans are billed in advance, monthly or, where offered, yearly, and each subscription covers the number of websites included in its plan. Dodo Payments processes payments as merchant of record and handles applicable taxes. You can cancel anytime from your dashboard, and your plan stays active until the paid period ends.",
  },
  {
    question: "Do agency credits expire?",
    answer:
      "Monthly credits expire when the next billing period starts. Credits you buy as a top-up don't expire, but you need an active agency plan to use them.",
  },
  {
    question: "Which websites can I add to my account?",
    answer:
      "You may only add websites that you own or are authorized to have audited, such as your clients' websites if you're an agency. You are responsible for keeping your account credentials secure, and you may not use the service to overload, attack or scrape third-party websites.",
  },
  {
    question: "How are changes to the terms handled?",
    answer:
      "CrawlSite.si may update its terms. If a change is material, it will notify you by email before the change takes effect. Continued use of the service after that date means you accept the updated terms.",
  },
];

const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

export default function TermsPage() {
  return (
    <ProsePage title="Terms of Service" path="/terms">
      <p>
        CrawlSite.si is an automated Answer Engine Optimization service. It crawls the public pages of websites you add, reports issues affecting how AI answer engines read them, and generates draft fixes. Plans are billed in advance through Dodo Payments and can be cancelled anytime. CrawlSite.si never publishes changes to your website and cannot guarantee rankings, citations or traffic.
      </p>
      <p>
        These terms govern your use of CrawlSite.si (&quot;we&quot;, &quot;us&quot;), an automated Answer Engine Optimization
        service. By creating an account or purchasing a plan you agree to them.
      </p>
      <h2>The service</h2>
      <p>
        CrawlSite.si crawls the public pages of websites you add to your account, reports issues that affect how AI answer
        engines read your site, and generates suggested fixes. Suggestions are provided as drafts for you to review.
        AI-generated content can contain mistakes, so review every suggestion before publishing it.
      </p>
      <p>
        If you connect GitHub, we can open pull requests with fixes in the repositories you choose, when you ask for one
        or when you turn on automatic pull requests. We can&apos;t merge them. Nothing on your website changes until you
        merge a pull request or publish a suggestion yourself.
      </p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>You may only add websites that you own or are authorized to have audited.</li>
        <li>You are responsible for keeping your account credentials secure.</li>
        <li>You may not use the service to overload, attack or scrape third-party websites.</li>
      </ul>
      <h2>Plans, billing and cancellation</h2>
      <p>
        Plans are billed in advance, monthly or, where offered, yearly; each subscription covers the number of websites included in its plan. Payments are processed by Dodo Payments, which acts as our
        merchant of record and handles applicable taxes. You can cancel at any time from your dashboard; your plan
        remains active until the end of the paid billing period and is not renewed afterwards. See our{" "}
        <Link href="/refund-policy">refund policy</Link> for refunds.
      </p>
      <h2>Agency plans and credits</h2>
      <p>These terms also apply if you have an agency plan. &quot;Clients&quot; are the businesses whose websites you add.</p>
      <ul>
        <li>
          <strong>What credits pay for:</strong> an audit costs {credits(CREDIT_COSTS.audit)}, a pull request with fixes{" "}
          {credits(CREDIT_COSTS.pull_request)} and an AI page fix {credits(CREDIT_COSTS.page_fix)}. Scheduled audits use credits too.
          Without enough credits, new work can&apos;t start; scheduled audits wait until you have more.
        </li>
        <li>
          <strong>Monthly credits</strong> are added when each billing period is paid. Unused ones expire when the next
          period starts. They are used before top-up credits.
        </li>
        <li>
          <strong>Top-up credits</strong> are a one-time purchase and don&apos;t expire. You need an active agency plan to use
          them. If your plan ends, they are kept for when you subscribe again.
        </li>
        <li>
          <strong>Returned credits:</strong> if an audit, pull request or page fix fails, or a pull request has nothing to change,
          its credits are returned automatically. Credits have no cash value and can&apos;t be transferred to another account.
        </li>
        <li>
          <strong>Changing plans:</strong> an upgrade starts right away with a new billing period and that plan&apos;s full monthly
          credits. The unused part of what you paid for the old plan is taken off the price, and unused monthly credits expire. A
          downgrade starts at your next renewal, and you need to be within the smaller plan&apos;s number of client websites.
        </li>
        <li>
          <strong>When the plan ends:</strong> audits stop and client reports go offline. Your clients&apos; websites and past
          results stay in your account until you remove them.
        </li>
        <li>
          <strong>Your clients:</strong> get their permission before you add their website or connect their Google Search
          Console or GitHub. Your agreement with them is yours alone: you set your own prices, and you are responsible for the
          reports and advice you give them.
        </li>
        <li>
          <strong>Client reports:</strong> anyone who has a report link can open the report, so share it with care. You can turn a
          link off at any time.
        </li>
        <li>
          <strong>Your branding and domain:</strong> only use a name, logo and domain that you have the right to use. You allow us to
          show them on your reports. We may remove branding or disconnect a domain that misleads people or infringes
          someone&apos;s rights.
        </li>
      </ul>
      <h2>Availability</h2>
      <p>
        We aim to keep CrawlSite.si available and accurate, but the service is provided &quot;as is&quot; without warranties of
        any kind. Search and AI engines decide independently what to show; we can&apos;t guarantee rankings, citations
        or traffic.
      </p>
      <h2>Liability</h2>
      <p>
        To the maximum extent permitted by law, our total liability for any claim relating to the service is limited
        to the amount you paid us in the 12 months before the claim.
      </p>
      <h2>Changes</h2>
      <p>
        We may update these terms. If a change is material we will notify you by email before it takes effect.
        Continued use after that date means you accept the updated terms.
      </p>
      <h2>Frequently asked questions</h2>
      {FAQ.map((item) => (
        <Fragment key={item.question}>
          <h3>{item.question}</h3>
          <p>{item.answer}</p>
        </Fragment>
      ))}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        }}
      />
    </ProsePage>
  );
}
