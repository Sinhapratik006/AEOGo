import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@/components/analytics";
import { appUrl } from "@/lib/env";
import { SITE_PAGES } from "@/lib/site-pages";
import "./globals.css";
import { X_HANDLE } from "@/lib/constants";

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
    default: SITE_PAGES[0].title,
    template: "%s · CrawlSite.si",
  },
  description: SITE_PAGES[0].description,
  // Set here rather than as files in this folder, which a page couldn't replace: client reports use the agency's logo.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/icon.png", sizes: "192x192", type: "image/png" },
    ],
    apple: { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
  },
  applicationName: "CrawlSite.si",
  authors: [{ name: "CrawlSite.si", url: "/about" }],
  // No index/follow here: it would contradict the noindex Next.js adds to 404 pages.
  robots: { "max-image-preview": "large" },
  openGraph: {
    type: "website",
    siteName: "CrawlSite.si",
    title: SITE_PAGES[0].title,
    description: SITE_PAGES[0].description,
  },
  twitter: { card: "summary_large_image", site: X_HANDLE, creator: X_HANDLE },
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
