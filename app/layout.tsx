import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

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
  twitter: {
    card: "summary_large_image",
    title: "FilmMatch.nl | De juiste film voor vanavond",
    description: siteDescription,
    images: ["/og-image.jpg"],
  },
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
        {children}
      </body>
    </html>
  );
}