import Link from "next/link";
import { ProsePage } from "@/components/marketing/prose-page";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/refund-policy");

export default function RefundPolicyPage() {
  return (
    <ProsePage title="Refund Policy" path="/refund-policy">
      <p>We want you to be happy with CrawlSite.si. This policy explains cancellations and refunds.</p>
      <h2>Cancel anytime</h2>
      <p>
        You can cancel a plan at any time from the website&apos;s page in your dashboard (for an agency plan, from the Agency
        page) or through the billing portal.
        The plan stays active until the end of the current billing period and will not renew.
      </p>
      <h2>Refunds</h2>
      <ul>
        <li>
          If your first audit could not be completed because of a problem on our side, <Link href="/contact">contact us</Link> within 14 days of
          purchase for a full refund.
        </li>
        <li>
          If you were charged twice for the same website, we will refund the duplicate charge in full.
        </li>
        <li>Other refund requests are reviewed case by case.</li>
      </ul>
      <h2>Agency plans and credits</h2>
      <ul>
        <li>
          <strong>Agency plans:</strong> the rules above apply. For an agency plan, &quot;first audit&quot; means the first audit of your
          first client website.
        </li>
        <li>
          <strong>Failed work:</strong> if an audit, pull request or page fix fails, its credits go back to your balance
          automatically. You don&apos;t need to ask.
        </li>
        <li>
          <strong>Credit top-ups:</strong> <Link href="/contact">contact us</Link> within 14 days of purchase for a full refund if none of the
          credits in the pack have been used. The credits are removed when the refund is paid. Once some are used, the pack
          can&apos;t be refunded.
        </li>
        <li>
          <strong>Monthly credits</strong> are part of the plan&apos;s price. Unused ones expire when the next billing period starts and
          aren&apos;t refunded separately.
        </li>
      </ul>
      <h2>Your legal rights</h2>
      <p>Nothing in this policy limits refund or cancellation rights that the law where you live gives you.</p>
      <h2>How refunds are paid</h2>
      <p>
        Refunds are issued through Dodo Payments, our merchant of record, to the original payment method. Depending on
        your bank, it can take 5 to 10 business days for the refund to appear.
      </p>
    </ProsePage>
  );
}
