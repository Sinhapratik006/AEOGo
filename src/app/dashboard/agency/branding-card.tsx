import { BrandingForm } from "@/components/dashboard/client-report";
import { Card } from "@/components/ui";
import type { Agency } from "@/db/schema";
import { AGENCY_TIERS } from "@/lib/agency-plans";
import { getBranding } from "@/lib/server/reports";

/** How client reports look: editable on plans with white label. */
export async function BrandingCard({ agency }: { agency: Agency }) {
  const branding = await getBranding(agency);
  return (
    <Card className="space-y-4 p-6">
      <div>
        <h2 className="font-semibold text-ink-900">Report branding</h2>
        <p className="mt-1 text-sm text-ink-600">
          {branding.whiteLabel
            ? "Client reports show your name, logo and color, and nothing about CrawlSite.si."
            : `Client reports say "Prepared by ${agency.name}" and mention CrawlSite.si. ${AGENCY_TIERS.agency_scale.name} replaces that with your own logo and color.`}
        </p>
      </div>
      {branding.whiteLabel && (
        <BrandingForm
          name={branding.name}
          accentColor={branding.accentColor}
          logoUrl={branding.logoVersion === null ? null : `/api/agency/branding/logo?v=${branding.logoVersion}`}
        />
      )}
    </Card>
  );
}
