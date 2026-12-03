import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Plus_Jakarta_Sans, Inter, JetBrains_Mono } from "next/font/google";
import { RippleTransitionProvider } from "@/components/transition/RippleTransitionProvider";
import { WebEntrance } from "@/components/motion/WebEntrance";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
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
};

export const viewport: Viewport = {
  themeColor: "#0f3548",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col bg-background text-primary-text selection:bg-primary selection:text-white">
        <WebEntrance />
        <RippleTransitionProvider>
          <Suspense fallback={null}>{children}</Suspense>
        </RippleTransitionProvider>
      </body>
    </html>
  );
}
