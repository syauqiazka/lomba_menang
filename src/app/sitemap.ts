import type { MetadataRoute } from "next";

const BASE_URL = "https://bismillah-menang.vercel.app";
const LAST_MODIFIED = new Date("2026-12-02T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = [
    "",
    "/peta",
    "/tren",
    "/asisten",
    "/community",
    "/community/guidelines",
    "/bantuan/donasi",
    "/bantuan/ajukan-kampanye",
    "/bantu",
    "/kasus",
    "/kasus/aceh-2026",
    "/kasus/ntt-2026",
    "/metodologi",
    "/sumber",
  ];

  return staticRoutes.map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified: LAST_MODIFIED,
    changeFrequency: route === "" || route === "/peta" ? "hourly" : "daily",
    priority: route === "" ? 1.0 : route === "/peta" || route === "/tren" ? 0.9 : 0.75,
  }));
}
