import Link from "next/link";
import { ContactForm } from "@/components/marketing/contact-form";
import { ProsePage } from "@/components/marketing/prose-page";
import { CONTACT_EMAIL } from "@/lib/constants";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/contact");

export default function ContactPage() {
  return (
    <ProsePage title="Contact CrawlSite.si" path="/contact" schemaType="ContactPage">
      <p>
        Send us a question about audits, plans, billing or privacy and we&apos;ll reply by email. Use the form below, or
        write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. If you&apos;re writing about{" "}
        <Link href="/bot">CrawlSiteBot</Link> visiting your site, please include your domain.
      </p>
      <h2>What to include</h2>
      <ul>
        <li>
          <strong>About an audit:</strong> the website address and, if you can, the page or issue you&apos;re asking about.
        </li>
        <li>
          <strong>About billing:</strong> the email address on your account. Payments are handled by Dodo Payments, so
          never send card details.
        </li>
        <li>
          <strong>About our crawler:</strong> your domain and roughly when the visits happened. You can also block
          CrawlSiteBot in robots.txt; <Link href="/bot">the crawler page</Link> shows how.
        </li>
        <li>
          <strong>About your data:</strong> what you&apos;d like us to export or delete. The{" "}
          <Link href="/privacy">privacy policy</Link> explains what we keep.
        </li>
      </ul>
      <h2>Answers you may find faster</h2>
      <p>
        Plans, limits and prices are on the <Link href="/pricing">pricing page</Link>, and cancellations and refunds are
        covered in the <Link href="/refund-policy">refund policy</Link>. To see where a website stands right now, run a
        free check with the <Link href="/ai-visibility-checker">AI visibility checker</Link> or the{" "}
        <Link href="/why-not-ranking">ranking checker</Link>. Neither needs an account.
      </p>
      <h2>Send a message</h2>
      <ContactForm />
    </ProsePage>
  );
}
