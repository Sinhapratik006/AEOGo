import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { appUrl } from "@/lib/env";
import "./globals.css";

// Self-hosted so builds don't depend on reaching fonts.googleapis.com.
const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: {
    default: "CrawlSite.si: AEO, SEO and GEO for Google and AI search",
    template: "%s · CrawlSite.si",
  },
  description:
    "CrawlSite.si audits your website for Google, ChatGPT, Perplexity and Google AI Overviews, writes the fixes with AI, and keeps monitoring your AEO, SEO and GEO scores automatically.",
  applicationName: "CrawlSite.si",
  openGraph: {
    type: "website",
    siteName: "CrawlSite.si",
    title: "CrawlSite.si: AEO, SEO and GEO for Google and AI search",
    description:
      "Rank on Google and get cited by AI: automated AEO, SEO and GEO audits with AI-written fixes, monitored continuously.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
