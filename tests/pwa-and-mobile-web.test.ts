import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../src/app/manifest";

const ROOT = process.cwd();

describe("ResQMap PWA Manifest, Icons & Safe Service Worker", () => {
  it("exposes valid standalone PWA manifest with 192px, 512px, and maskable PNG icons present on disk", () => {
    const m = manifest();
    expect(m.name).toContain("ResQMap");
    expect(m.short_name).toBe("ResQMap");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toBe("#0f3548");

    const icons = m.icons ?? [];
    const icon192 = icons.find((i) => i.sizes === "192x192" && i.type === "image/png");
    const icon512 = icons.find(
      (i) => i.sizes === "512x512" && i.type === "image/png" && i.purpose === "any"
    );
    const maskable512 = icons.find(
      (i) => i.sizes === "512x512" && i.type === "image/png" && i.purpose === "maskable"
    );

    expect(icon192?.src).toBe("/icons/icon-192.png");
    expect(icon512?.src).toBe("/icons/icon-512.png");
    expect(maskable512?.src).toBe("/icons/icon-maskable-512.png");

    for (const rel of [
      "public/icons/icon-192.png",
      "public/icons/icon-512.png",
      "public/icons/icon-maskable-512.png",
    ]) {
      expect(existsSync(path.join(ROOT, rel))).toBe(true);
    }

    expect((m.shortcuts ?? []).map((s) => s.url)).toEqual(
      expect.arrayContaining(["/peta", "/kebutuhan", "/community"])
    );
  });

  it("enforces strict public-only Service Worker bypasses for auth, evidence, moderation, verify, and mutations", () => {
    const swPath = path.join(ROOT, "public/sw.js");
    expect(existsSync(swPath)).toBe(true);
    const swCode = readFileSync(swPath, "utf8");

    expect(swCode).toContain('request.method !== "GET"');
    expect(swCode).toContain("scope=mine");
    for (const sensitivePrefix of [
      "/api/auth",
      "/api/aid/verify",
      "/api/aid/evidence",
      "/api/community/evidence",
      "/api/community/moderation",
      "/verifikasi",
      "/akun",
    ]) {
      expect(swCode).toContain(sensitivePrefix);
    }
  });

  it("implements responsive mobile bottom navigation and bottom sheets without splitting routes", () => {
    const bottomNavPath = path.join(ROOT, "src/components/layout/MobileBottomNav.tsx");
    const regionPanelPath = path.join(ROOT, "src/components/map/RegionPanel.tsx");
    const incidentPanelPath = path.join(ROOT, "src/components/map/IncidentPanel.tsx");

    expect(existsSync(bottomNavPath)).toBe(true);
    const bottomNavCode = readFileSync(bottomNavPath, "utf8");
    expect(bottomNavCode).toContain("lg:hidden");
    expect(bottomNavCode).toContain("pb-safe");
    expect(bottomNavCode).toContain('"/peta"');
    expect(bottomNavCode).toContain('"/kebutuhan"');
    expect(bottomNavCode).toContain('"/community"');

    const regionPanelCode = readFileSync(regionPanelPath, "utf8");
    const incidentPanelCode = readFileSync(incidentPanelPath, "utf8");
    expect(regionPanelCode).toContain("rounded-t-3xl");
    expect(regionPanelCode).toContain("md:rounded-none");
    expect(incidentPanelCode).toContain("rounded-t-3xl");
    expect(incidentPanelCode).toContain("md:rounded-none");
  });
});
