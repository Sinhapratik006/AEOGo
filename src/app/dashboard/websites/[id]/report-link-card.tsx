import { ReportLinkActions } from "@/components/dashboard/client-report";
import { Card } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { getReportLink } from "@/lib/server/reports";

/** The private link an agency sends its client. */
export async function ReportLinkCard({ websiteId }: { websiteId: string }) {
  const link = await getReportLink(websiteId);
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-semibold text-ink-900">Client report</h2>
        <p className="mt-1 text-sm text-ink-600">
          {link
            ? "Anyone with this link can see the report, without signing in. It always shows the latest audit."
            : "Create a private link to a read-only report for this client: scores, AI answers, Google positions and what was fixed."}
        </p>
      </div>
      <ReportLinkActions websiteId={websiteId} url={link?.url ?? null} />
      {link && (
        <p className="text-xs text-ink-500">
          {link.lastViewedAt ? `Last opened ${relativeTime(link.lastViewedAt)}.` : "Not opened yet."} Your own visits while signed in
          don&apos;t count.
        </p>
      )}
    </Card>
  );
}
