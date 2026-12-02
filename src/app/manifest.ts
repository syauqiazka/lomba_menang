import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ResQMap — Transparansi Kebencanaan & Bantuan Terkonfirmasi",
    short_name: "ResQMap",
    description:
      "Platform transparansi kebencanaan berbasis peta: kejadian bencana, dampak, kebutuhan warga, dan bantuan terkonfirmasi diterima.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f7f9",
    theme_color: "#0f3548",
    lang: "id",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
      {
        src: "/images/resqmap-logo.jpg",
        sizes: "512x512",
        type: "image/jpeg",
      },
    ],
  };
}
