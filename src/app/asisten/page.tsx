import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout } from "@/components/layout";
import { DisasterAssistantClient } from "@/components/agent/DisasterAssistantClient";

export const metadata: Metadata = {
  title: "Asisten AI Bencana | Transparansi Bantuan Bencana Indonesia",
  description:
    "Tanya jawab data bencana terkini, tren wilayah, dan status akses bantuan menggunakan Google ADK dan dua server MCP Zero-Trust.",
};

export default function AsistenPage() {
  return (
    <MainLayout>
      <div className="container-main py-8 md:py-12">
        <div className="max-w-4xl mx-auto space-y-6">
          <header className="space-y-2 border-b border-border pb-6">
            <p className="text-xs font-mono uppercase tracking-wider text-secondary-text">
              Google ADK + Streamable HTTP MCP
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-primary">
              Asisten Analis Bencana
            </h1>
            <p className="text-secondary-text text-sm md:text-base max-w-2xl">
              Ajukan pertanyaan tentang kejadian bencana terbaru, perbandingan tren antarprovinsi,
              atau indeks bahaya inaRISK dengan data terverifikasi dari instansi resmi.
            </p>
          </header>

          <Suspense
            fallback={
              <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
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
