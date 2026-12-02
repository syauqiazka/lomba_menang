import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MainLayout, PageHero } from "@/components/layout";
import { EventDetailClient } from "@/components/events/EventDetailClient";
import { getDisasterEventDetailWithTimeline } from "@/lib/aid-store";

interface EventDetailPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: "Detail Kejadian, Kebutuhan & Bantuan | ResQMap",
  description:
    "Profil lengkap kejadian bencana: wilayah terdampak, kebutuhan terverifikasi, bantuan terkonfirmasi diterima, selisih kebutuhan, dan timeline sumber resmi.",
};

async function EventDetailLoader({ eventId }: { eventId: string }) {
  await connection();
  const detail = await getDisasterEventDetailWithTimeline(eventId, {
    includeSimulation: false,
  });
  if (!detail) {
    notFound();
  }

  const eventType = detail.event.type.toUpperCase();
  const heroImage =
    eventType === "EARTHQUAKE" || eventType === "VOLCANO"
      ? "/images/case-ntt-volcano.jpg"
      : eventType === "FLOOD" || eventType === "LANDSLIDE" || eventType === "EXTREME_WEATHER"
        ? "/images/case-aceh-hydro.jpg"
        : "/images/karhutla-forest-haze.jpg";

  return (
    <>
      <PageHero
        compact
        eyebrow={`ResQMap · ${detail.event.typeLabel}`}
        title={detail.event.name}
        description={
          detail.event.description ??
          "Pantauan dampak wilayah terdampak, kebutuhan masyarakat, bantuan terkonfirmasi diterima, dan timeline bukti resmi."
        }
        imageSrc={heroImage}
        imageAlt={`Latar kejadian ${detail.event.name}`}
      />
      <div className="container-main py-8 md:py-12">
        <EventDetailClient initialDetail={detail} />
      </div>
    </>
  );
}

export default async function EventDetailPage({ params }: EventDetailPageProps) {
  const { id } = await params;

  return (
    <MainLayout hasHero>
      <Suspense
        fallback={
          <div className="container-main py-24 space-y-6">
            <div className="h-44 rounded-2xl border border-border bg-white animate-pulse" />
            <div className="h-72 rounded-2xl border border-border bg-white animate-pulse" />
          </div>
        }
      >
        <EventDetailLoader eventId={id} />
      </Suspense>
    </MainLayout>
  );
}
