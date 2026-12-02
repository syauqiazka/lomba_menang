import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/moderasi", "/community/moderation", "/akun", "/login"],
      },
    ],
    sitemap: "https://bismillah-menang.vercel.app/sitemap.xml",
  };
}
