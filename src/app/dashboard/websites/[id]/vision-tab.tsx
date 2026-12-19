import Link from "next/link";
import { CopyButton } from "@/components/dashboard/draft-actions";
import { VisionForm } from "@/components/dashboard/vision-form";
import { Badge, Card, Notice, ScoreRing } from "@/components/ui";
import type { Audit, Website } from "@/db/schema";
import { ENGINE_LABEL } from "@/lib/aeo/ai-provider";
import { sameVision, visionMatch, type Match, type VisionCheck } from "@/lib/aeo/brand-vision";
import { formatDate } from "@/lib/format";
import { PLANS } from "@/lib/plans";

const MATCH: Record<Match, { label: string; tone: "green" | "amber" | "red" }> = {
  yes: { label: "Yes", tone: "green" },
  partly: { label: "Partly", tone: "amber" },
  no: { label: "No", tone: "red" },
};

function Result({ check, shownFixes }: { check: VisionCheck; shownFixes: number }) {
  const said = check.points.filter((p) => p.ai === "yes").length;
  const locked = check.fixes.length - shownFixes;
  return (
    <>
      <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <ScoreRing score={visionMatch(check.points)} size={88} />
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-lg font-semibold text-ink-900">How close AI is to your vision</h2>
          <p className="text-sm text-ink-600">
            AI clearly says {said} of the {check.points.length} things you want to be known for. Checked {formatDate(check.checkedAt)}.
          </p>
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">What AI says about you now</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {check.descriptions.map((d) => (
            <Card key={d.engine} className="p-5">
              <h3 className="text-sm font-semibold text-ink-900">{ENGINE_LABEL[d.engine] ?? d.engine}</h3>
              <p className="mt-2 text-sm whitespace-pre-line text-ink-700">{d.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">Your vision, point by point</h2>
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">You want to be known for</th>
                <th scope="col" className="px-4 py-3 font-medium">AI says it</th>
                <th scope="col" className="px-4 py-3 font-medium">Your website says it</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {check.points.map((p) => (
                <tr key={p.point}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink-900">{p.point}</p>
                    <p className="mt-0.5 text-ink-600">{p.note}</p>
                  </td>
                  <td className="px-4 py-3 align-top"><Badge tone={MATCH[p.ai].tone}>{MATCH[p.ai].label}</Badge></td>
                  <td className="px-4 py-3 align-top"><Badge tone={MATCH[p.site].tone}>{MATCH[p.site].label}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      {check.mistakes.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink-900">What AI gets wrong</h2>
          <Card className="p-5">
            <ul className="space-y-3 text-sm">
              {check.mistakes.map((m) => (
                <li key={m.said}>
                  <p className="text-ink-600">AI says: {m.said}</p>
                  <p className="mt-0.5 font-medium text-ink-900">Correct: {m.correct}</p>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">Fixes to get there</h2>
        <ol className="space-y-3">
          {check.fixes.slice(0, shownFixes).map((f, i) => (
            <li key={f.title}>
              <Card className="space-y-2 p-5 text-sm">
                <h3 className="text-base font-semibold text-ink-900">
                  {i + 1}. {f.title}
                </h3>
                {f.where && <p className="break-all text-ink-500">Where: {f.where}</p>}
                <p className="text-ink-600">{f.why}</p>
                {f.copy && (
                  <div className="space-y-2">
                    <p className="rounded-lg bg-ink-50 p-3 whitespace-pre-line text-ink-800">{f.copy}</p>
                    <CopyButton text={f.copy} label="Copy text" />
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ol>
        {locked > 0 && (
          <Notice
            title={`${locked} more fix${locked === 1 ? "" : "es"} for your vision`}
            action={
              <Link href="#upgrade" className="text-sm font-semibold hover:underline">
                See paid plans
              </Link>
            }
          >
            Paid plans show every fix, with text you can publish.
          </Notice>
        )}
        <p className="text-xs text-ink-500">
          Check the facts and fill in anything in [brackets] before you publish. Assistants that search the web can pick up
          changes once search engines revisit your pages. What they know without searching only changes when their makers release
          new models, which can take months. Nobody can guarantee what an AI says.
        </p>
      </section>
    </>
  );
}

/** The customer's vision of how AI should describe them, next to what it says today. */
export function VisionTab({ site, audit }: { site: Website; audit: Audit }) {
  const report = audit.visibility?.status === "completed" ? audit.visibility : null;
  const saved = site.brandVision;
  const check = audit.visionCheck;
  const outdated = saved && (!check || !sameVision(saved, check.vision));

  return (
    <div className="space-y-8">
      <VisionForm
        websiteId={site.id}
        initial={saved ?? { statement: report?.offering ?? "", knownFor: [] }}
        isSaved={Boolean(saved)}
      />
      {outdated && (
        <Notice tone="gray" title="Your vision is waiting to be checked">
          Your next regular audit asks AI about you and compares the answers. To see it sooner, click Run audit now.
          {check && " The results below are for your earlier vision."}
        </Notice>
      )}
      {check ? (
        <Result check={check} shownFixes={PLANS[site.plan].growthPlanItems} />
      ) : (
        report?.aiBrandSummary && (
          <Card className="p-5">
            <h2 className="font-semibold text-ink-900">What AI knows about you without searching</h2>
            <p className="mt-2 text-sm text-ink-700">{report.aiBrandSummary}</p>
          </Card>
        )
      )}
    </div>
  );
}
