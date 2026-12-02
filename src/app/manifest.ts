import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bismillah Menang — Transparansi Bantuan Bencana Indonesia",
    short_name: "Bismillah Menang",
    description:
      "Platform transparansi informasi kebencanaan 38 provinsi, telemetri resmi BMKG/BNPB, asisten AI read-only, dan kurasi kampanye eksternal.",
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
    ],
  };
}
