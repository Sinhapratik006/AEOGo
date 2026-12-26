import Link from "next/link";
import { ProsePage } from "@/components/marketing/prose-page";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/terms");

export default function TermsPage() {
  return (
    <ProsePage title="Terms of Service" path="/terms">
      <p>
        CrawlSite.si is an automated Answer Engine Optimization service. It crawls the public pages of websites you add, reports issues affecting how AI answer engines read them, and generates draft fixes. Plans are billed monthly in advance through Dodo Payments and can be cancelled anytime. CrawlSite.si never modifies your website and cannot guarantee rankings, citations or traffic.
      </p>
      <p>
        These terms govern your use of CrawlSite.si (&quot;we&quot;, &quot;us&quot;), an automated Answer Engine Optimization
        service. By creating an account or purchasing a plan you agree to them.
      </p>
      <h2>The service</h2>
      <p>
        CrawlSite.si crawls the public pages of websites you add to your account, reports issues that affect how AI answer
        engines read your site, and generates suggested fixes. Suggestions are provided as drafts for you to review;
        we never modify your website. AI-generated content can contain mistakes, so review every suggestion before
        publishing it.
      </p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>You may only add websites that you own or are authorized to have audited.</li>
        <li>You are responsible for keeping your account credentials secure.</li>
        <li>You may not use the service to overload, attack or scrape third-party websites.</li>
      </ul>
      <h2>Plans, billing and cancellation</h2>
      <p>
        Plans are billed monthly in advance; each subscription covers the number of websites included in its plan. Payments are processed by Dodo Payments, which acts as our
        merchant of record and handles applicable taxes. You can cancel at any time from your dashboard; your plan
        remains active until the end of the paid billing period and is not renewed afterwards. See our{" "}
        <Link href="/refund-policy">refund policy</Link> for refunds.
      </p>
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
      <h3>What does CrawlSite.si do?</h3>
      <p>CrawlSite.si is an automated Answer Engine Optimization service. It crawls the public pages of websites you add to your account, reports issues that affect how AI answer engines read your site, and generates suggested fixes that you review yourself.</p>
      <h3>Does CrawlSite.si change my website automatically?</h3>
      <p>No. Suggestions are provided as drafts for you to review, and CrawlSite.si states that it never modifies your website. Because AI-generated content can contain mistakes, the terms ask you to review every suggestion before publishing it.</p>
      <h3>Can CrawlSite.si guarantee that ChatGPT or Perplexity will cite my site?</h3>
      <p>No. The terms say search and AI engines decide independently what to show, so CrawlSite.si cannot guarantee rankings, citations or traffic. The service is provided &quot;as is&quot; without warranties of any kind.</p>
      <h3>How does billing and cancellation work?</h3>
      <p>Plans are billed monthly in advance, and each subscription covers the number of websites included in its plan. Dodo Payments processes payments as merchant of record and handles applicable taxes. You can cancel anytime from your dashboard, and your plan stays active until the paid period ends.</p>
      <h3>Which websites can I add to my account?</h3>
      <p>You may only add websites that you own or are authorized to have audited. You are responsible for keeping your account credentials secure, and you may not use the service to overload, attack or scrape third-party websites.</p>
      <h3>How are changes to the terms handled?</h3>
      <p>CrawlSite.si may update its terms. If a change is material, it will notify you by email before the change takes effect. Continued use of the service after that date means you accept the updated terms.</p>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "What does CrawlSite.si do?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "CrawlSite.si is an automated Answer Engine Optimization service. It crawls the public pages of websites you add to your account, reports issues that affect how AI answer engines read your site, and generates suggested fixes that you review yourself.",
                },
              },
              {
                "@type": "Question",
                name: "Does CrawlSite.si change my website automatically?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "No. Suggestions are provided as drafts for you to review, and CrawlSite.si states that it never modifies your website. Because AI-generated content can contain mistakes, the terms ask you to review every suggestion before publishing it.",
                },
              },
              {
                "@type": "Question",
                name: "Can CrawlSite.si guarantee that ChatGPT or Perplexity will cite my site?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "No. The terms say search and AI engines decide independently what to show, so CrawlSite.si cannot guarantee rankings, citations or traffic. The service is provided \"as is\" without warranties of any kind.",
                },
              },
              {
                "@type": "Question",
                name: "How does billing and cancellation work?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Plans are billed monthly in advance, and each subscription covers the number of websites included in its plan. Dodo Payments processes payments as merchant of record and handles applicable taxes. You can cancel anytime from your dashboard, and your plan stays active until the paid period ends.",
                },
              },
              {
                "@type": "Question",
                name: "Which websites can I add to my account?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "You may only add websites that you own or are authorized to have audited. You are responsible for keeping your account credentials secure, and you may not use the service to overload, attack or scrape third-party websites.",
                },
              },
              {
                "@type": "Question",
                name: "How are changes to the terms handled?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "CrawlSite.si may update its terms. If a change is material, it will notify you by email before the change takes effect. Continued use of the service after that date means you accept the updated terms.",
                },
              },
            ],
          }),
        }}
      />
    </ProsePage>
  );
}
