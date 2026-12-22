import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { PwaSetup } from "../components/InstallApp";
import Snow from "../components/Snow";
import { Analytics } from "@vercel/analytics/next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteDescription =
  "Ontdek films die passen bij jouw smaak en die je nu kunt kijken op Netflix, Prime Video, Disney+, HBO Max en Videoland.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.filmmatch.nl"),
  title: "FilmMatch.nl | De juiste film voor vanavond",
  description: siteDescription,
  openGraph: {
    type: "website",
    locale: "nl_NL",
    siteName: "FilmMatch.nl",
    title: "FilmMatch.nl | De juiste film voor vanavond",
    description: siteDescription,
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "FilmMatch.nl – De juiste film voor vanavond" }],
  },
  // App op het beginscherm (iPhone en Android).
  applicationName: "FilmMatch",
  appleWebApp: { capable: true, title: "FilmMatch", statusBarStyle: "black" },
  icons: {
    icon: [{ url: "/icons/favicon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "FilmMatch.nl | De juiste film voor vanavond",
    description: siteDescription,
    images: ["/og-image.jpg"],
  },
};

export const viewport: Viewport = {
  themeColor: "#173553",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="nl"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#060913] text-neutral-100 selection:bg-sky-500 selection:text-black">
        <PwaSetup />
        <Snow />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
