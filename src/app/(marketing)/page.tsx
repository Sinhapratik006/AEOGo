import { faqJsonLd } from "@/components/marketing/faq";
import { HomeContent } from "@/components/marketing/home-content";
import { JsonLd } from "@/components/ui";
import { CONTACT_EMAIL, SOCIAL_PROFILES } from "@/lib/constants";
import { appUrl } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { pageMetadata } from "@/lib/page-metadata";
import { sitePage } from "@/lib/site-pages";

export const metadata = pageMetadata("/");

export default function HomePage() {
  const base = appUrl();
  const { title, updated } = sitePage("/");
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              "@id": `${base}/#organization`,
              name: "CrawlSite.si",
              url: `${base}/`,
              logo: { "@type": "ImageObject", url: `${base}/icon-512.png`, width: 512, height: 512 },
              ...(SOCIAL_PROFILES.length > 0 && { sameAs: SOCIAL_PROFILES }),
              areaServed: "Worldwide",
              contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT_EMAIL, url: `${base}/contact`, availableLanguage: "English" },
            },
            {
              "@type": "WebSite",
              "@id": `${base}/#website`,
              name: "CrawlSite.si",
              url: `${base}/`,
              inLanguage: "en",
              publisher: { "@id": `${base}/#organization` },
            },
            {
              "@type": "WebPage",
              "@id": `${base}/#webpage`,
              name: title,
              url: `${base}/`,
              dateModified: updated,
              inLanguage: "en",
              author: { "@id": `${base}/#organization` },
              isPartOf: { "@id": `${base}/#website` },
              about: { "@id": `${base}/#organization` },
            },
          ],
        }}
      />
      <JsonLd data={faqJsonLd()} />
      <HomeContent updated={updated} updatedLabel={formatDate(updated)} />
    </>
  );
}
