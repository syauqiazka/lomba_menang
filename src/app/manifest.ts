import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "ResQMap — Transparansi Kebencanaan & Bantuan Terkonfirmasi",
    short_name: "ResQMap",
    description:
      "Platform transparansi kebencanaan berbasis peta: kejadian bencana, dampak, kebutuhan warga, dan bantuan terkonfirmasi diterima.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f3f6f8",
    theme_color: "#0f3548",
    lang: "id",
    categories: ["government", "news", "utilities"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
    shortcuts: [
      {
        name: "Peta Kebencanaan Live",
        short_name: "Peta",
        description: "Pantau sebaran kejadian bencana dan status akses wilayah Indonesia",
        url: "/peta",
      },
      {
        name: "Kebutuhan & Bantuan",
        short_name: "Kebutuhan",
        description: "Lihat rekonsiliasi kebutuhan warga terdampak dan bantuan terkonfirmasi",
        url: "/kebutuhan",
      },
      {
        name: "Laporan Masyarakat",
        short_name: "Laporan",
        description: "Baca dan kirim laporan kondisi lapangan terverifikasi",
        url: "/community",
      },
    ],
  };
}
