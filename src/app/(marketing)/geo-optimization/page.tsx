import Link from "next/link";
import { FreeCheck } from "@/components/marketing/free-check";
import { Cite, SOURCES } from "@/components/marketing/guide-shared";
import { CheckList, ScoreExplainer, ToolPage, type ToolFaq } from "@/components/marketing/tool-page";
import { pageMetadata } from "@/lib/page-metadata";

const PATH = "/geo-optimization";
export const metadata = pageMetadata(PATH);

const FAQS: ToolFaq[] = [
  {
    question: "What is GEO optimization?",
    answer:
      "GEO (Generative Engine Optimization) is the practice of making your content more likely to be quoted and cited by generative AI engines such as ChatGPT, Perplexity, Gemini and Google AI Overviews. It focuses on credibility and quotability: statistics, cited sources, clear authorship and content that's easy to extract.",
  },
  {
    question: "Is GEO different from SEO?",
    answer:
      "Yes, but they build on each other. SEO helps a page get crawled, indexed and ranked. GEO works on what the page says and how it's written, so an AI engine that has found the page is more willing to quote it. Without the SEO basics, GEO work has nothing to build on.",
  },
  {
    question: "Does keyword stuffing help with GEO?",
    answer:
      "No. In the Princeton-led study that introduced GEO, adding more keywords brought little to no improvement in how visible a source was in AI answers, while citing sources, adding quotations and adding statistics worked best.",
  },
  {
    question: "How long does GEO take to show results?",
    answer:
      "It depends on how often AI engines and search engines recrawl your pages, which can take days to weeks. Changes to robots.txt and structured data can be picked up on the next crawl; building a reputation as a cited source takes longer.",
  },
  {
    question: "What does the free GEO checker score?",
    answer:
      "It checks your homepage for statistics and concrete numbers, cited sources, author and date signals, lists and tables, short quotable paragraphs and Organization structured data that defines your brand and links to its profiles.",
  },
];

export default function GeoOptimizationPage() {
  return (
    <ToolPage
      path={PATH}
      heading="GEO optimization: free checker and guide"
      toolName="CrawlSite.si GEO Checker"
      intro={
        <p>
          GEO (generative engine optimization) makes your content more likely to be cited by AI engines such as ChatGPT, Perplexity
          and Google AI Overviews. Check your site&apos;s GEO score for free below, then use the guide to see what research says
          actually works.
        </p>
      }
      tool={<FreeCheck focus="geo" id="geo-url" />}
      faqs={FAQS}
    >
      <h2>What is generative engine optimization?</h2>
      <p>
        Generative engine optimization is the work of making a web page a source that AI engines want to quote. An AI engine that
        answers a question usually reads several pages and then writes one reply, citing only some of them. GEO improves the odds that
        your page is one of the cited sources.
      </p>
      <p>
        The term comes from a{" "}
        <Cite href={SOURCES.geo}>2023 paper by researchers at Princeton University and partners</Cite>, published at KDD 2024. They
        tested nine ways of rewriting web content against a benchmark of 10,000 queries.
      </p>

      <h2>What the research found</h2>
      <figure>
        <table>
          <thead>
            <tr>
              <th scope="col">Method</th>
              <th scope="col">Result in the study</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Citing sources</td>
              <td>Among the best performers</td>
            </tr>
            <tr>
              <td>Adding quotations</td>
              <td>Among the best performers</td>
            </tr>
            <tr>
              <td>Adding statistics</td>
              <td>Among the best performers</td>
            </tr>
            <tr>
              <td>Keyword stuffing</td>
              <td>Little to no improvement</td>
            </tr>
          </tbody>
        </table>
        <figcaption className="mt-2 text-sm text-ink-500">
          Source: Aggarwal et al., <Cite href={SOURCES.geo}>&ldquo;GEO: Generative Engine Optimization&rdquo;</Cite>. The best
          methods raised a source&apos;s visibility in AI answers by up to about 40%.
        </figcaption>
      </figure>
      <p>
        The lesson is that AI engines reward evidence, not repetition. A page that states specific facts and names where they come
        from is easier to trust and easier to quote.
      </p>

      <h2>What the GEO checker tests</h2>
      <p>These are the GEO checks the free tool runs on your homepage:</p>
      <CheckList pillar="geo" />

      <h2>A GEO checklist you can apply today</h2>
      <ol>
        <li>
          <strong>Add specific numbers.</strong> Replace &ldquo;fast&rdquo; or &ldquo;many customers&rdquo; with measured figures,
          and say where they come from.
        </li>
        <li>
          <strong>Link to your sources.</strong> Cite studies, official documentation and primary data, not just other blogs.
        </li>
        <li>
          <strong>Show who wrote it and when.</strong> Add an author or organization byline and a visible updated date.
        </li>
        <li>
          <strong>Write quotable paragraphs.</strong> Keep paragraphs short, and start each section with a sentence that makes sense
          on its own.
        </li>
        <li>
          <strong>Use lists and tables</strong> for steps, comparisons and specifications.
        </li>
        <li>
          <strong>Define your brand.</strong> Add Organization structured data with <code>sameAs</code> links to your official
          profiles, so AI engines connect your site to the rest of your presence.
        </li>
      </ol>

      <h2>GEO, AEO and SEO work together</h2>
      <p>
        GEO only helps if AI engines can reach your page in the first place, which is what the <Link href="/aeo-checker">AEO checker</Link>{" "}
        tests. And because AI search often starts from a search index, the basics in the <Link href="/seo-audit">SEO audit</Link> still
        come first. Google itself says there&apos;s{" "}
        <Cite href={SOURCES.google}>no special optimization needed for its AI features</Cite> beyond its existing Search guidance.
        The <Link href="/ai-visibility-checker">AI visibility checker</Link> scores all three at once.
      </p>

      <ScoreExplainer />
    </ToolPage>
  );
}
