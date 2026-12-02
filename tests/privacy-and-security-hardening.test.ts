import { describe, it, expect, beforeEach } from "vitest";
import { stripImageMetadataForPrivacy } from "@/lib/image-privacy";
import { evaluateApiRequestSecurity, resetRateLimitStore } from "@/lib/security";
import {
  getCommunityEvidenceForDownload,
  resetCommunityStoreForTests,
  submitCommunityReport,
  uploadCommunityEvidence,
} from "@/lib/community-store";

function buildSyntheticJpegWithExif(extraTail = ""): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]); // APP0 JFIF stub
  const exifPayload = Buffer.from("Exif\0\0GPSLatitude=-6.2088;GPSLongitude=106.8456", "latin1");
  const app1Header = Buffer.alloc(4);
  app1Header[0] = 0xff;
  app1Header[1] = 0xe1;
  app1Header.writeUInt16BE(2 + exifPayload.length, 2);
  const sos = Buffer.concat([
    Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x00]),
    Buffer.from(`entropy-scan-payload-${extraTail}`, "latin1"),
    Buffer.from([0xff, 0xd9]),
  ]);

  return Buffer.concat([soi, app0, app1Header, exifPayload, sos]);
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4, 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function buildSyntheticPngWithExif(): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = makePngChunk("IHDR", Buffer.alloc(13, 1));
  const textMeta = makePngChunk("tEXt", Buffer.from("gps-location\0-6.2,106.8", "latin1"));
  const exifChunk = makePngChunk("eXIf", Buffer.from("MM\0*GPS_DATA_SENSITIVE", "latin1"));
  const idat = makePngChunk("IDAT", Buffer.from("pixel-idat-data", "latin1"));
  const iend = makePngChunk("IEND", Buffer.alloc(0));
  return Buffer.concat([sig, ihdr, textMeta, exifChunk, idat, iend]);
}

describe("Privacy EXIF Stripping & CSRF Security Hardening", () => {
  beforeEach(() => {
    resetCommunityStoreForTests();
    resetRateLimitStore();
  });

  it("strips JPEG APP1 EXIF/GPS metadata while preserving SOI, APP0, SOS, and EOI", () => {
    const raw = buildSyntheticJpegWithExif("safe-pixels");
    const result = stripImageMetadataForPrivacy(raw, "image/jpeg");

    expect(result.metadataStripped).toBe(true);
    expect(result.hadExifOrGps).toBe(true);
    expect(result.buffer[0]).toBe(0xff);
    expect(result.buffer[1]).toBe(0xd8);
    expect(result.buffer.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));

    const textAfter = result.buffer.toString("latin1");
    expect(textAfter).not.toContain("GPSLatitude");
    expect(textAfter).not.toContain("106.8456");
    expect(textAfter).toContain("entropy-scan-payload-safe-pixels");
  });

  it("strips PNG eXIf and tEXt metadata chunks while keeping IHDR, IDAT, and IEND", () => {
    const rawPng = buildSyntheticPngWithExif();
    const result = stripImageMetadataForPrivacy(rawPng, "image/png");

    expect(result.metadataStripped).toBe(true);
    expect(result.hadExifOrGps).toBe(true);

    const ascii = result.buffer.toString("latin1");
    expect(ascii).toContain("IHDR");
    expect(ascii).toContain("IDAT");
    expect(ascii).toContain("IEND");
    expect(ascii).not.toContain("eXIf");
    expect(ascii).not.toContain("GPS_DATA_SENSITIVE");
    expect(ascii).not.toContain("gps-location");
  });

  it("detects QRIS markers on raw uploaded JPEG bytes AND stores stripped bytes without EXIF/GPS", () => {
    const sub = submitCommunityReport({
      submitterUserId: "usr_privacy_tester",
      submitterRole: "APPLICANT",
      category: "INFRASTRUCTURE_DAMAGE",
      title: "Kerusakan Jembatan Desa Lapangan",
      description: "Jembatan utama tidak dapat dilalui kendaraan roda empat akibat erosi bantaran sungai.",
      provinceCode: "11",
      provinceName: "Aceh",
      regencyName: "Aceh Tengah",
      honestyConfirmed: true,
    });
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;

    const rawWithExifAndQris = buildSyntheticJpegWithExif("00020101-id.co.qris");
    const uploadRes = uploadCommunityEvidence({
      reportId: sub.report.id,
      submitterUserId: "usr_privacy_tester",
      filename: "lapangan.jpg",
      mimeType: "image/jpeg",
      buffer: rawWithExifAndQris,
    });

    expect(uploadRes.ok).toBe(true);
    if (!uploadRes.ok) return;

    expect(uploadRes.evidence.hasQrisMarker).toBe(true);
    expect(uploadRes.evidence.safetySummary).toContain("Metadata EXIF/GPS dihapus otomatis");

    const downloaded = getCommunityEvidenceForDownload(
      {
        userId: "mod_auditor",
        displayName: "Auditor",
        role: "MODERATOR",
        iat: 1,
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      uploadRes.evidence.id
    );
    expect(downloaded.ok).toBe(true);
    if (!downloaded.ok) return;
    expect(downloaded.bytes.toString("latin1")).not.toContain("GPSLatitude");
  });

  it("blocks cross-origin POST requests via Origin-vs-Host CSRF check while allowing same-origin and GET", () => {
    const crossOriginPost = evaluateApiRequestSecurity({
      pathname: "/api/community/reports",
      search: "",
      method: "POST",
      ip: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      origin: "https://evil-attacker.example",
      host: "bismillah-menang.vercel.app",
    });
    expect(crossOriginPost.action).toBe("RESTRICT");
    expect(crossOriginPost.status).toBe(403);
    expect(crossOriginPost.code).toBe("CSRF_ORIGIN_MISMATCH");

    const sameOriginPost = evaluateApiRequestSecurity({
      pathname: "/api/community/reports",
      search: "",
      method: "POST",
      ip: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      origin: "https://bismillah-menang.vercel.app",
      host: "bismillah-menang.vercel.app",
    });
    expect(sameOriginPost.action).toBe("ALLOW");
    expect(sameOriginPost.status).toBe(200);

    const crossOriginGet = evaluateApiRequestSecurity({
      pathname: "/api/community/reports",
      search: "",
      method: "GET",
      ip: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      origin: "https://other-reader.example",
      host: "bismillah-menang.vercel.app",
    });
    expect(crossOriginGet.action).toBe("ALLOW");
    expect(crossOriginGet.status).toBe(200);
  });
});
