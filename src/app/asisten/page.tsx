import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { Badge } from "@/components/ui/Badge";
import { DisasterAssistantClient } from "@/components/agent/DisasterAssistantClient";

export const metadata: Metadata = {
  title: "Asisten AI Bencana | Transparansi Bantuan Bencana Indonesia",
  description:
    "Tanya jawab data bencana terkini, tren wilayah, dan status akses bantuan menggunakan Google ADK dan dua server MCP Zero-Trust.",
};

export default function AsistenPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        eyebrow="Google ADK + Streamable HTTP MCP"
        title="Asisten Analis Bencana"
        description="Ajukan pertanyaan tentang kejadian bencana terbaru, perbandingan tren antarprovinsi, atau indeks bahaya inaRISK dengan data terverifikasi dari instansi resmi."
        imageSrc="/images/editorial-obsidian-globe.jpg"
        imageAlt="Meja obsidian dan bola dunia analisis AI"
        badges={
          <Badge variant="safe" size="sm">
            Read-Only · HMAC-SHA256
          </Badge>
        }
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-4xl mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-6 text-sm text-secondary-text">
                Memuat asisten analis bencana...
              </div>
            }
          >
            <DisasterAssistantClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
