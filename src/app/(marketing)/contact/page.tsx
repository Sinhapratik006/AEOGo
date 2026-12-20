import Link from "next/link";
import { ContactForm } from "@/components/marketing/contact-form";
import { ProsePage } from "@/components/marketing/prose-page";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/contact");

export default function ContactPage() {
  return (
    <ProsePage title="Contact CrawlSite.si">
      <p>
        Send us a question about audits, plans, billing or privacy and we&apos;ll reply by email. If you&apos;re writing about{" "}
        <Link href="/bot">CrawlSiteBot</Link> visiting your site, please include your domain.
      </p>
      <ContactForm />
    </ProsePage>
  );
}
