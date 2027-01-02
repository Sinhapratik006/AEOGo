import { DomainForm, DomainSetup } from "@/components/dashboard/report-domain";
import { Badge, Card } from "@/components/ui";
import type { Agency } from "@/db/schema";
import { registrableDomain } from "@/lib/aeo/ranking";
import { getReportDomain } from "@/lib/server/report-domain";
import { usesWhiteLabel } from "@/lib/server/reports";
import { customDomainsAvailable } from "@/lib/vercel";

/** The agency's own domain for client reports, on plans with white label. */
export async function DomainCard({ agency }: { agency: Agency }) {
  if (!usesWhiteLabel(agency) || !customDomainsAvailable()) return null;
  const domain = await getReportDomain(agency.id);
  const connected = domain?.status === "verified";
  return (
    <Card className="space-y-4 p-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold text-ink-900">Report domain</h2>
          {domain && <Badge tone={connected ? "active" : "amber"}>{connected ? "Connected" : "Waiting for DNS"}</Badge>}
        </div>
        <p className="mt-1 text-sm text-ink-600">
          {connected
            ? `Report links now start with https://${domain.domain}. Links you already sent keep working.`
            : domain
              ? `Add these records where you manage DNS for ${registrableDomain(domain.domain)}, then check them here.`
              : "Show client reports on a subdomain of your own website, like reports.youragency.com."}
        </p>
      </div>
      {domain ? (
        <DomainSetup domain={domain.domain} root={registrableDomain(domain.domain) ?? domain.domain} records={domain.records} connected={connected} />
      ) : (
        <DomainForm />
      )}
    </Card>
  );
}
