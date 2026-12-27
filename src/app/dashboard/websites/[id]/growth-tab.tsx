import { eq } from "drizzle-orm";
import Link from "next/link";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/dashboard/draft-actions";
import { Badge, Card, Notice, SeverityBadge } from "@/components/ui";
import { getDb } from "@/db";
import { issues, type Audit, type Website } from "@/db/schema";
import { brandFoundOn, questionsCiting, type ContentIdea, type PlatformPick, type RedditKit, type RedditPost } from "@/lib/aeo/growth-plan";
import { INFORMATIONAL_CODES, issueCategory, issueInfo, SEVERITY_RANK } from "@/lib/aeo/issues";
import type { VisibilityReport } from "@/lib/aeo/visibility";
import type { Severity } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { PLANS } from "@/lib/plans";

const TOP_ISSUES = 5;

function Section({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
        <p className="mt-1 text-sm text-ink-600">{intro}</p>
      </div>
      {children}
    </section>
  );
}

function Locked({ count, noun }: { count: number; noun: string }) {
  if (count <= 0) return null;
  return (
    <Notice
      title={`${count} more ${noun}${count === 1 ? "" : "s"} in your plan`}
      action={
        <Link href="#upgrade" className="text-sm font-semibold hover:underline">
          See paid plans
        </Link>
      }
    >
      Paid plans show the full growth plan for this website.
    </Notice>
  );
}

async function TopIssues({ audit, websiteId }: { audit: Audit; websiteId: string }) {
  const rows = await getDb()
    .select({ url: issues.url, code: issues.code, severity: issues.severity })
    .from(issues)
    .where(eq(issues.auditId, audit.id));
  const byCode = new Map<string, { code: string; severity: Severity; urls: Set<string> }>();
  for (const row of rows) {
    if (INFORMATIONAL_CODES.has(row.code)) continue;
    const entry = byCode.get(row.code) ?? { code: row.code, severity: row.severity, urls: new Set<string>() };
    if (SEVERITY_RANK[row.severity] < SEVERITY_RANK[entry.severity]) entry.severity = row.severity;
    entry.urls.add(row.url);
    byCode.set(row.code, entry);
  }
  const sorted = [...byCode.values()].sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.urls.size - a.urls.size,
  );
  return (
    <Section
      title="Your biggest issues"
      intro={
        sorted.length > TOP_ISSUES
          ? `The ${TOP_ISSUES} most important of ${sorted.length} kinds of problem we found. The AEO, SEO and GEO tabs list them all.`
          : "Every kind of problem we found, most important first."
      }
    >
      <Card className="p-5">
        {sorted.length === 0 ? (
          <p className="text-sm text-ink-600">No issues found. Your website passed every check.</p>
        ) : (
          <ol className="space-y-4 text-sm">
            {sorted.slice(0, TOP_ISSUES).map((issue) => {
              const info = issueInfo(issue.code);
              const tab = issueCategory(issue.code).toLowerCase();
              return (
                <li key={issue.code}>
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={issue.severity} />
                    <Link
                      href={`/dashboard/websites/${websiteId}?tab=${["aeo", "seo", "geo"].includes(tab) ? tab : "aeo"}#issue-${issue.code}`}
                      className="font-medium text-ink-900 hover:underline"
                    >
                      {info.title}
                    </Link>
                    <span className="text-ink-500">
                      {info.scope === "site" ? "site-wide" : `${issue.urls.size} page${issue.urls.size === 1 ? "" : "s"}`}
                    </span>
                  </div>
                  <p className="mt-1 text-ink-600">{info.fix}</p>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </Section>
  );
}

function Platform({ platform, rank, report }: { platform: PlatformPick; rank: number; report: VisibilityReport | null }) {
  const cited = report ? questionsCiting(report, platform.domain) : 0;
  return (
    <Card className="space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-ink-900">
          {rank}. {platform.name}
        </h3>
        <Badge tone={platform.fit === "high" ? "green" : "gray"}>{platform.fit === "high" ? "Great fit" : "Good fit"}</Badge>
        {cited > 0 && (
          <Badge tone="indigo">
            AI cited it for {cited} of your questions
          </Badge>
        )}
        {report && brandFoundOn(report, platform.domain) && <Badge tone="blue">You&apos;re already mentioned here</Badge>}
      </div>
      <p className="text-sm text-ink-600">{platform.why}</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-800">
        {platform.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {platform.starterPost && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-aurora-600">See a first post you can edit</summary>
          <p className="mt-2 rounded-lg bg-ink-50 p-3 whitespace-pre-line text-ink-800">{platform.starterPost}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <CopyButton text={platform.starterPost} label="Copy post" />
            <span className="text-xs text-ink-500">Fill in anything in [brackets] and check the platform&apos;s rules before posting.</span>
          </div>
        </details>
      )}
    </Card>
  );
}

function Idea({ idea }: { idea: ContentIdea }) {
  return (
    <Card className="space-y-2 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-ink-900">{idea.title}</h3>
        {idea.format && <Badge>{idea.format}</Badge>}
      </div>
      {idea.question && <p className="text-sm text-ink-500">Answers: &ldquo;{idea.question}&rdquo;</p>}
      <p className="text-sm text-ink-600">{idea.why}</p>
      {idea.outline.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-aurora-600">See the outline</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-800">
            {idea.outline.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

const redditUrl = (subreddit: string) => `https://www.reddit.com/${subreddit}/`;

function SubredditLink({ name }: { name: string }) {
  return (
    <a href={redditUrl(name)} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-aurora-600 hover:underline">
      {name}
    </a>
  );
}

/** "**bold**" inside a line, as Reddit shows it. */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
        /^\*\*[^*]+\*\*$/.test(part) ? (
          <strong key={i} className="font-semibold text-ink-900">
            {part.slice(2, -2)}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

function List({ ordered, children }: { ordered: boolean; children: ReactNode }) {
  return ordered ? (
    <ol className="list-decimal space-y-1 pl-5">{children}</ol>
  ) : (
    <ul className="list-disc space-y-1 pl-5">{children}</ul>
  );
}

/** Shows a post's Reddit markdown: "- " and "1. " lines as lists, everything else as paragraphs. */
function PostBody({ body }: { body: string }) {
  const blocks: Array<{ type: "p" | "ul" | "ol"; lines: string[] }> = [];
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    const type = bullet ? "ul" : numbered ? "ol" : "p";
    const content = bullet?.[1] ?? numbered?.[1] ?? line;
    const last = blocks[blocks.length - 1];
    if (type !== "p" && last?.type === type) last.lines.push(content);
    else blocks.push({ type, lines: [content] });
  }
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-ink-50 p-3 text-ink-800">
      {blocks.map((block, i) =>
        block.type === "p" ? (
          <p key={i}>
            <Inline text={block.lines[0]} />
          </p>
        ) : (
          <List key={i} ordered={block.type === "ol"}>
            {block.lines.map((line, j) => (
              <li key={j}>
                <Inline text={line} />
              </li>
            ))}
          </List>
        ),
      )}
    </div>
  );
}

function Post({ post, rank }: { post: RedditPost; rank: number }) {
  return (
    <Card className="space-y-2 p-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-ink-500">{rank}.</span>
        <SubredditLink name={post.subreddit} />
        {post.kind && <Badge>{post.kind}</Badge>}
      </div>
      {post.targetQuestion && (
        <p className="text-ink-500">
          Written to rank for: <span className="font-medium text-ink-800">&ldquo;{post.targetQuestion}&rdquo;</span>
        </p>
      )}
      <h4 className="font-semibold text-ink-900">{post.title}</h4>
      {post.why && <p className="text-ink-500">{post.why}</p>}
      <details>
        <summary className="cursor-pointer font-medium text-aurora-600">See the post</summary>
        <PostBody body={post.body} />
        <div className="mt-2 flex flex-wrap gap-3">
          <CopyButton text={post.title} label="Copy title" />
          <CopyButton text={post.body} label="Copy post" />
        </div>
      </details>
    </Card>
  );
}

function RedditSection({ kit }: { kit: RedditKit }) {
  return (
    <Section
      title="Reddit marketing"
      intro="Google and AI assistants like ChatGPT often show Reddit threads. Each post answers a question your customers search for, so it can rank and be quoted. Warm up your own account first, then post in the communities where your customers ask."
    >
      {kit.subreddits.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {kit.subreddits.map((sub) => (
            <Card key={sub.name} className="space-y-1.5 p-5 text-sm">
              <SubredditLink name={sub.name} />
              <p className="text-ink-600">{sub.why}</p>
              {sub.rulesToCheck && (
                <p className="text-ink-800">
                  <span className="font-semibold">Check the rules for: </span>
                  {sub.rulesToCheck}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}

      {kit.warmup.length > 0 && (
        <Card className="p-5 text-sm">
          <h3 className="font-semibold text-ink-900">Warm up your account</h3>
          <p className="mt-1 text-ink-600">
            Communities trust accounts with a real history. Follow these steps on your own account before any post mentions your business.
          </p>
          <ol className="mt-4 space-y-4">
            {kit.warmup.map((stage) => (
              <li key={stage.stage}>
                <p className="font-semibold text-ink-900">
                  {stage.stage}
                  {stage.goal && <span className="font-normal text-ink-600"> · {stage.goal}</span>}
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-ink-800">
                  {stage.actions.map((action) => (
                    <li key={action}>{action}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <h3 className="pt-2 font-semibold text-ink-900">{kit.posts.length} posts ready to edit</h3>
      <div className="grid gap-4 md:grid-cols-2">
        {kit.posts.map((post, i) => (
          <Post key={post.title} post={post} rank={i + 1} />
        ))}
      </div>
      <p className="text-xs text-ink-500">
        Fill in anything in [brackets]. Post from one account of your own, say you run the business whenever you mention it, and follow each
        subreddit&apos;s rules on self-promotion. Never ask for upvotes or use extra accounts: Reddit bans both.
      </p>
    </Section>
  );
}

/** One place to see what to fix, who to beat, where to market and what to publish. */
export function GrowthTab({ site, audit }: { site: Website; audit: Audit }) {
  const plan = audit.growth;
  const report = audit.visibility?.status === "completed" ? audit.visibility : null;
  const shown = PLANS[site.plan].growthPlanItems;
  const answered = report?.questions.filter((q) => !q.error).length ?? 0;

  return (
    <div className="space-y-10">
      <TopIssues audit={audit} websiteId={site.id} />

      {!plan ? (
        <Notice tone="gray" title="Your competitors, platforms and content ideas aren't ready yet">
          They&apos;re written after an audit that measures your AI visibility. Run a new audit to get them.
        </Notice>
      ) : (
        <>
          <Section
            title="Your competitors"
            intro="Businesses your customers could choose instead, picked from the websites AI cites for your questions and any you named."
          >
            {plan.competitors.length === 0 ? (
              <Card className="p-5 text-sm text-ink-600">
                AI didn&apos;t cite any direct competitor for your questions.{" "}
                <Link href={`/dashboard/websites/${site.id}?tab=tracking`} className="font-medium text-aurora-600 hover:underline">
                  Name your competitors
                </Link>{" "}
                to compare yourself with them.
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {plan.competitors.slice(0, shown).map((c) => (
                  <Card key={c.domain} className="space-y-2 p-5 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-ink-900">{c.name || c.domain}</h3>
                      <a
                        href={`https://${c.domain}`}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="text-aurora-600 hover:underline"
                      >
                        {c.domain}
                      </a>
                    </div>
                    {report && (
                      <p className="text-ink-500">
                        AI cited them for {questionsCiting(report, c.domain)} of {answered} questions
                      </p>
                    )}
                    <p className="text-ink-600">{c.strengths}</p>
                    <p className="text-ink-800">
                      <span className="font-semibold">How to win: </span>
                      {c.howToWin}
                    </p>
                  </Card>
                ))}
              </div>
            )}
            <Locked count={plan.competitors.length - shown} noun="competitor" />
          </Section>

          <Section title="Best places to market your business" intro={plan.audience || "Where your customers are, best first."}>
            {plan.platforms.slice(0, shown).map((p, i) => (
              <Platform key={p.name} platform={p} rank={i + 1} report={report} />
            ))}
            <Locked count={plan.platforms.length - shown} noun="platform" />
          </Section>

          <Section title="What to publish next" intro="Pages for your own website, aimed at the questions where AI doesn't cite you yet.">
            <div className="grid gap-4 md:grid-cols-2">
              {plan.contentIdeas.slice(0, shown).map((idea) => (
                <Idea key={idea.title} idea={idea} />
              ))}
            </div>
            <Locked count={plan.contentIdeas.length - shown} noun="content idea" />
          </Section>

          {PLANS[site.plan].redditPosts > 0 &&
            (plan.reddit ? (
              <RedditSection kit={plan.reddit} />
            ) : (
              <Notice tone="gray" title="Your Reddit posts aren't ready yet">
                They&apos;re written with your next growth plan, after an audit that measures your AI visibility.
              </Notice>
            ))}

          <p className="text-xs text-ink-500">
            Written by AI from your audit on {formatDate(plan.generatedAt)} and refreshed about once a week. The citation counts
            are measured; the advice is a suggestion, so check it before you act on it.
          </p>
        </>
      )}
    </div>
  );
}
