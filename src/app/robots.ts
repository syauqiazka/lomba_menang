import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/verifikasi", "/community/moderation", "/akun", "/login"],
      },
    ],
    sitemap: "https://lombamenang.vercel.app/sitemap.xml",
  };
}
