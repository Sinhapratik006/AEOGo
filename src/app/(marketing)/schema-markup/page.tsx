import Link from "next/link";
import { FreeCheck } from "@/components/marketing/free-check";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { ToolPage, type ToolFaq } from "@/components/marketing/tool-page";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/schema-markup";
export const metadata = pageMetadata(PATH);

const PRE = "overflow-x-auto rounded-xl bg-surface p-4 font-mono text-[13px] leading-relaxed text-ink-800 ring-1 ring-ink-200";

const ORGANIZATION_EXAMPLE = `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Example Studio",
  "url": "https://www.example.com/",
  "logo": "https://www.example.com/logo.png",
  "sameAs": [
    "https://www.linkedin.com/company/example-studio",
    "https://x.com/examplestudio"
  ]
}
</script>`;

const ARTICLE_EXAMPLE = `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "How to choose running shoes",
  "datePublished": "2026-11-03",
  "dateModified": "2026-12-01",
  "author": {
    "@type": "Person",
    "name": "Jane Doe",
    "url": "https://www.example.com/about/jane"
  },
  "publisher": { "@type": "Organization", "name": "Example Studio" }
}
</script>`;

const FAQS: ToolFaq[] = [
  {
    question: "What is schema markup?",
    answer:
      "Schema markup is code that describes what a page is about in a vocabulary search engines share, from schema.org. It labels things like your organization, an article's author and date, or a product's price, so search engines and AI tools don't have to guess.",
  },
  {
    question: "Does schema markup improve rankings?",
    answer:
      "Not directly. Structured data helps Google understand a page and makes it eligible for rich results, such as product prices or review stars, which can earn more clicks. Google says it doesn't guarantee rich results even when the markup is correct.",
  },
  {
    question: "Which format should I use: JSON-LD, Microdata or RDFa?",
    answer:
      "Use JSON-LD. Google supports all three formats but recommends JSON-LD, because it sits in one script block and doesn't have to be woven into your HTML.",
  },
  {
    question: "Is FAQ schema still worth adding?",
    answer:
      "For rich results, usually not. Since August 2023 Google shows FAQ rich results only for well-known, authoritative government and health websites. The markup is still valid and still describes your questions and answers to machines, so it does no harm on a page with a real FAQ.",
  },
  {
    question: "How do I check my schema markup?",
    answer:
      "Run the free checker on this page to see whether your homepage has structured data, whether it parses, and whether your brand is defined. Then use Google's Rich Results Test to see which rich results a page qualifies for, and the Schema Markup Validator for full schema.org validation.",
  },
];

export default function SchemaMarkupPage() {
  return (
    <ToolPage
      path={PATH}
      heading="Schema markup checker and guide"
      toolName="CrawlSite.si Schema Markup Checker"
      intro={
        <p>
          Schema markup is structured data, usually a JSON-LD script, that tells search engines and AI tools exactly what a page
          describes. Enter your address to check whether your homepage has valid structured data and defines your brand, then use the
          guide below to add what&apos;s missing.
        </p>
      }
      tool={<FreeCheck focus="aeo" id="schema-url" />}
      faqs={FAQS}
    >
      <h2>What the checker looks for</h2>
      <ul>
        <li>
          <strong>Structured data present:</strong> the page has at least one JSON-LD block.
        </li>
        <li>
          <strong>Valid structured data:</strong> every block is valid JSON and has an <code>@context</code>. Engines skip a block
          that doesn&apos;t parse.
        </li>
        <li>
          <strong>Brand defined on the homepage:</strong> there&apos;s Organization, Person or LocalBusiness markup that names you.
        </li>
        <li>
          <strong>Brand linked to its profiles:</strong> that markup has a <code>sameAs</code> list of your official profiles.
        </li>
      </ul>
      <p>
        The same check also scores your SEO, AEO and GEO, so you&apos;ll see crawler access, titles and other issues alongside your
        schema results.
      </p>

      <h2>What does a schema markup checker look for?</h2>
      <p>
        A schema markup checker tests whether your homepage has valid structured data, usually a JSON-LD script, and whether that
        markup names your brand. Our free checker needs no signup, and it also looks at your robots.txt, sitemap, llms.txt and AI
        crawler access.
      </p>
      <p>
        If something is missing, start with Organization markup. The organization schema JSON-LD example on this page shows the
        basics: name, url, logo and a sameAs list of your official profiles. Paste it into your homepage and replace the values with
        your own.
      </p>
      <ul>
        <li>Structured data present: the page has at least one JSON-LD block.</li>
        <li>
          Valid structured data: every block is valid JSON and has an @context, because engines skip a block that doesn&apos;t
          parse.
        </li>
        <li>Brand defined: the homepage has Organization, Person or LocalBusiness markup that names you.</li>
        <li>Brand linked: that markup includes a sameAs list of your official profiles.</li>
        <li>
          Server rendering: put the script in the HTML your server sends, as many AI crawlers don&apos;t run JavaScript.
        </li>
      </ul>

      <h2>Why schema markup matters</h2>
      <p>
        <Cite href={SOURCES.structuredData}>Google&apos;s introduction to structured data</Cite> explains that it uses the markup to
        understand a page and to show rich results, such as prices, ratings and event dates. AI tools benefit from the same clarity:
        a JSON-LD block states your company name, author and publication date outright instead of leaving them to be inferred from
        the page layout. That matters more as AI summaries take clicks: in a{" "}
        <Cite href={SOURCES.pew}>Pew Research Center study</Cite>, people clicked a regular result on 8% of Google visits that
        showed an AI summary, against 15% when none appeared.
      </p>
      <p>
        Schema matters most for your brand. Organization markup on your homepage, with a <code>sameAs</code> list pointing to your
        LinkedIn, X or Wikipedia profiles, tells machines that these are all the same company. That helps when your brand name is
        also an ordinary word, or is shared with another business.
      </p>

      <h2>Which schema types to use</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Page</th>
            <th scope="col">Schema type</th>
            <th scope="col">What to include</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Homepage</td>
            <td>Organization (or LocalBusiness), WebSite</td>
            <td>name, url, logo, sameAs; address and opening hours for a local business</td>
          </tr>
          <tr>
            <td>Blog post or guide</td>
            <td>Article or BlogPosting</td>
            <td>headline, author, datePublished, dateModified</td>
          </tr>
          <tr>
            <td>Product page</td>
            <td>Product with Offer</td>
            <td>name, image, price, priceCurrency, availability</td>
          </tr>
          <tr>
            <td>Any page below the homepage</td>
            <td>BreadcrumbList</td>
            <td>the path from the homepage to the current page</td>
          </tr>
          <tr>
            <td>Software or online tool</td>
            <td>SoftwareApplication or WebApplication</td>
            <td>name, applicationCategory, offers</td>
          </tr>
        </tbody>
      </table>

      <h2>Example: Organization markup for your homepage</h2>
      <p>
        Paste this into your homepage&apos;s HTML and replace the values with your own. The full list of properties is on{" "}
        <Cite href={SOURCES.schemaOrganization}>schema.org/Organization</Cite>.
      </p>
      <pre className={PRE}>
        <code>{ORGANIZATION_EXAMPLE}</code>
      </pre>

      <h2>Example: Article markup for a blog post</h2>
      <p>
        Who wrote a page and when it was last updated help readers and machines judge whether to trust it, so mark both up on every
        article. Keep{" "}
        <code>dateModified</code> in step with real updates.
      </p>
      <pre className={PRE}>
        <code>{ARTICLE_EXAMPLE}</code>
      </pre>

      <h2>How to add and test schema markup</h2>
      <ol>
        <li>
          <strong>Write one JSON-LD block per page.</strong> Put it in a <code>&lt;script type=&quot;application/ld+json&quot;&gt;</code>{" "}
          tag in the page&apos;s <code>&lt;head&gt;</code> or <code>&lt;body&gt;</code>. Several types can share one block inside an{" "}
          <code>@graph</code> array.
        </li>
        <li>
          <strong>Render it on the server.</strong> Make sure the script is in the HTML your server sends. Many AI crawlers don&apos;t
          run JavaScript, so markup added by a tag manager after the page loads can be missed.
        </li>
        <li>
          <strong>Test it.</strong> Use Google&apos;s <Cite href={SOURCES.richResultsTest}>Rich Results Test</Cite> to see which rich
          results the page qualifies for, and the <Cite href={SOURCES.schemaValidator}>Schema Markup Validator</Cite> to check it
          against the full schema.org vocabulary.
        </li>
        <li>
          <strong>Watch Search Console.</strong> After Google recrawls the page, the Enhancements reports list any errors in your
          markup.
        </li>
      </ol>

      <h2>Common schema mistakes</h2>
      <ul>
        <li>
          <strong>Marking up content visitors can&apos;t see.</strong> Google&apos;s{" "}
          <Cite href={SOURCES.sdPolicies}>structured data guidelines</Cite> say not to mark up content that isn&apos;t visible to
          readers of the page. Reviews, prices and FAQs in the markup must also appear on the page.
        </li>
        <li>
          <strong>Expecting FAQ rich results.</strong> Google{" "}
          <Cite href={SOURCES.faqChanges}>limited FAQ rich results in 2023</Cite> to well-known government and health websites, and
          stopped showing HowTo rich results.
        </li>
        <li>
          <strong>Broken JSON.</strong> A missing comma or an unescaped quote makes the whole block unreadable. The checker above
          catches this.
        </li>
        <li>
          <strong>Out-of-date values.</strong> A price, opening hours or <code>dateModified</code> that no longer matches the page
          makes the markup unreliable.
        </li>
      </ul>
      <p>
        Schema is one part of being understood by AI search. For the rest, see the <Link href="/aeo-checker">AEO checker</Link> for
        crawler access and the <Link href="/geo-optimization">GEO guide</Link> for content that gets cited.
      </p>
    </ToolPage>
  );
}
