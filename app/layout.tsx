import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppProviders } from "@/components/providers/app-providers";
import { AppShell } from "@/components/layout/app-shell";
import { loadCachedPublicBootstrap } from "@/lib/queries/bootstrap";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Light is the default theme; ThemeColorSync updates this at runtime
  // when the user picks Dark (or System on a dark device).
  themeColor: "#f3f6fa",
};

export const metadata: Metadata = {
  applicationName: "Socialize",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Socialize",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  title: {
    default: "Socialize — Share moments, ideas, and visual craft",
    template: "%s · Socialize",
  },
  description:
    "A modern, responsive social platform for text and multi-image posts, real-time direct messaging, voice notes, and live audio & video calls.",
  openGraph: {
    type: "website",
    siteName: "Socialize",
    title: "Socialize — Share moments, ideas, and visual craft",
    description:
      "Share photos and ideas, follow creators, send real-time DMs & voice notes, and connect over live audio & video calls.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Socialize — Share moments, ideas, and visual craft",
    description:
      "Share photos and ideas, follow creators, send real-time DMs & voice notes, and connect over live audio & video calls.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialData = await loadCachedPublicBootstrap().catch(() => null);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${geistMono.variable} h-full`}
    >
      <body className="min-h-full font-sans antialiased">
        <AppProviders initialData={initialData}>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
