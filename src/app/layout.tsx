import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Bricolage_Grotesque, IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import { WebEntrance } from "@/components/motion/WebEntrance";
import { PwaManager } from "@/components/pwa/PwaManager";
import "./globals.css";

const bricolageGrotesque = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-ibm-plex",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ResQMap — Transparansi Kebencanaan, Kebutuhan & Bantuan Terkonfirmasi",
  description:
    "ResQMap adalah platform transparansi kebencanaan berbasis peta untuk melacak kejadian, kebutuhan masyarakat terdampak, bantuan terkonfirmasi diterima, dan status verifikasi resmi.",
  metadataBase: new URL("https://lombamenang.vercel.app"),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "ResQMap — Transparansi Kebencanaan & Bantuan Terkonfirmasi",
    description:
      "Lacak lokasi bencana, dampak wilayah, kebutuhan masyarakat, dan bantuan terkonfirmasi diterima secara transparan.",
    type: "website",
    locale: "id_ID",
    siteName: "ResQMap",
  },
  twitter: {
    card: "summary_large_image",
    title: "ResQMap — Transparansi Kebencanaan & Bantuan Terkonfirmasi",
    description:
      "Lacak lokasi bencana, dampak wilayah, kebutuhan masyarakat, dan bantuan terkonfirmasi diterima secara transparan.",
  },
  robots: {
    index: true,
    follow: true,
  },
  appleWebApp: {
    capable: true,
    title: "ResQMap",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0f3548",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${bricolageGrotesque.variable} ${ibmPlexSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col bg-background text-primary-text selection:bg-primary selection:text-white">
        <WebEntrance />
        <Suspense fallback={null}>
          {children}
          <PwaManager />
        </Suspense>
      </body>
    </html>
  );
}
