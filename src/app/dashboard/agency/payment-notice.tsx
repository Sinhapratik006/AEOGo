import { ManageBillingButton } from "@/components/dashboard/website-actions";
import { Notice } from "@/components/ui";
import type { Agency } from "@/db/schema";
import { isAutomationStatus } from "@/lib/constants";

export function PaymentNotice({ agency }: { agency: Agency }) {
  if (agency.status !== "past_due" && agency.status !== "on_hold") return null;
  return (
    <Notice tone="red" title="Your last payment didn't go through" action={<ManageBillingButton label="Update payment method" variant="primary" />}>
      {isAutomationStatus(agency.status) ? "Update your payment method to keep your plan." : "Audits are stopped until the payment succeeds."}
    </Notice>
  );
}
