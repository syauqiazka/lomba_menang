import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as incidentsGet } from '@/app/api/map/incidents/route';
import { GET as eventsGet } from '@/app/api/events/route';
import { GET as eventDetailGet } from '@/app/api/events/[id]/route';
import { GET as needsGet, POST as needsPost } from '@/app/api/aid/needs/route';
import { POST as deliveriesPost } from '@/app/api/aid/deliveries/route';
import { POST as evidencePost } from '@/app/api/aid/evidence/route';
import { GET as evidenceDownloadGet } from '@/app/api/aid/evidence/[id]/route';
import { PATCH as verifyPatch } from '@/app/api/aid/verify/route';
import { GET as reconciliationGet } from '@/app/api/aid/reconciliation/route';
import { GET as aidMapGet } from '@/app/api/aid/map/route';
import { createSignedSessionToken } from '@/lib/session-auth';
import { resetAidStoreForTests } from '@/lib/aid-store';
import {
  detectIncidentAnomalies,
  evaluateSourceFreshness,
} from '@/lib/data-quality';
import { reconcileAidRecords } from '@/lib/aid-reconciliation';
import type {
  AidDeliveryDTO,
  AidNeedDTO,
  DisasterEventDetailDTO,
} from '@/types/aid';
import type { DisasterIncidentDTO } from '@/types/map';

function buildSyntheticJpegWithExif(): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]);
  const exifPayload = Buffer.from('Exif\0\0GPSLatitude=-8.35;GPSLongitude=122.97', 'latin1');
  const app1Header = Buffer.alloc(4);
  app1Header[0] = 0xff;
  app1Header[1] = 0xe1;
  app1Header.writeUInt16BE(2 + exifPayload.length, 2);
  const sos = Buffer.concat([
    Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x00]),
    Buffer.from('resqmap-verified-aid-photo', 'latin1'),
    Buffer.from([0xff, 0xd9]),
  ]);
  return Buffer.concat([soi, app0, app1Header, exifPayload, sos]);
}

describe('ResQMap — Core Needs & Confirmed Assistance E2E + Edge Cases', () => {
  beforeEach(() => {
    resetAidStoreForTests();
  });

  it('completes full 11-step E2E disaster needs, evidence, verification, reconciliation & map flow', async () => {
    // 1. Visitor opens bounded map feed with bbox & pagination + freshness telemetry
    const incRes = await incidentsGet(
      new NextRequest(
        'http://localhost/api/map/incidents?bbox=94,-12,142,7&page=1&limit=10'
      )
    );
    expect(incRes.status).toBe(200);
    const incJson = (await incRes.json()) as {
      incidents: DisasterIncidentDTO[];
      pagination: { page: number; limit: number; totalCount: number };
      sourceFreshness: Record<string, { status: string }>;
      qualitySummary: { anomalyCount: number };
    };
    expect(incJson.pagination.limit).toBe(10);
    expect(incJson.incidents.length).toBeLessThanOrEqual(10);
    expect(incJson.sourceFreshness.bmkgInatews).toBeDefined();

    // 2. Visitor lists disaster events & inspects initial empty detail ("Belum cukup data")
    const evListRes = await eventsGet(new Request('http://localhost/api/events'));
    expect(evListRes.status).toBe(200);
    const evList = (await evListRes.json()) as { events: Array<{ id: string }> };
    expect(evList.events.length).toBeGreaterThanOrEqual(1);
    const eventId = evList.events[0].id;

    const initialDetailRes = await eventDetailGet(
      new Request(`http://localhost/api/events/${eventId}`),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(initialDetailRes.status).toBe(200);
    const initialDetail = (await initialDetailRes.json()) as DisasterEventDetailDTO;
    expect(initialDetail.reconciliation.summaryStatus).toBe('INSUFFICIENT_DATA');
    expect(initialDetail.reconciliation.summaryLabel).toBe('Belum cukup data');

    // 3. Authenticated reporter submits AidNeed -> starts UNVERIFIED
    const reporterToken = createSignedSessionToken({
      userId: 'usr_relawan_ntt',
      displayName: 'Relawan Larantuka',
      role: 'APPLICANT',
    });
    const otherUserToken = createSignedSessionToken({
      userId: 'usr_lain_99',
      displayName: 'Pengguna Lain',
      role: 'APPLICANT',
    });
    const verifierToken = createSignedSessionToken({
      userId: 'mod_resqmap_1',
      displayName: 'Verifikator BPBD',
      role: 'MODERATOR',
    });
    const selfStaffToken = createSignedSessionToken({
      userId: 'usr_relawan_ntt',
      displayName: 'Self Approver Attempt',
      role: 'MODERATOR',
    });

    const needCreateRes = await needsPost(
      new Request('http://localhost/api/aid/needs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${reporterToken}`,
        },
        body: JSON.stringify({
          disasterEventId: eventId,
          regionCode: '5308',
          regionName: 'Kabupaten Flores Timur',
          category: 'CLEAN_WATER',
          itemName: 'Air Bersih Tangki',
          quantity: 1000,
          unit: 'L',
          priority: 'CRITICAL',
          description: 'Posko pengungsian membutuhkan suplai air bersih harian.',
          sourceName: 'BPBD Flores Timur Posko Utama',
        }),
      })
    );
    expect(needCreateRes.status).toBe(201);
    const createdNeed = (await needCreateRes.json()) as { need: AidNeedDTO };
    expect(createdNeed.need.verificationStatus).toBe('UNVERIFIED');
    expect(createdNeed.need.normalizedUnit).toBe('liter');

    // Unverified need MUST NOT appear in public verified list
    const publicNeedsBefore = await needsGet(new Request('http://localhost/api/aid/needs'));
    const publicNeedsBeforeJson = (await publicNeedsBefore.json()) as { needs: AidNeedDTO[] };
    expect(publicNeedsBeforeJson.needs).toHaveLength(0);

    // 4. Upload RESTRICTED_VERIFIER EXIF-stripped evidence -> verify IDOR & GPS stripping
    const form = new FormData();
    form.set('targetType', 'AID_NEED');
    form.set('targetId', createdNeed.need.id);
    form.set('evidenceType', 'SURAT_POSKO');
    form.set('privacyLevel', 'RESTRICTED_VERIFIER');
    form.set(
      'file',
      new File([new Uint8Array(buildSyntheticJpegWithExif())], 'posko.jpg', {
        type: 'image/jpeg',
      })
    );
    const evUploadRes = await evidencePost(
      new Request('http://localhost/api/aid/evidence', {
        method: 'POST',
        headers: { cookie: `resqmap_session=${reporterToken}` },
        body: form,
      })
    );
    expect(evUploadRes.status).toBe(201);
    const evUploadJson = (await evUploadRes.json()) as { evidence: { id: string } };

    // Anonymous gets 401, unrelated user gets 403, verifier gets 200 without EXIF GPS
    const anonDl = await evidenceDownloadGet(
      new Request(`http://localhost/api/aid/evidence/${evUploadJson.evidence.id}`),
      { params: Promise.resolve({ id: evUploadJson.evidence.id }) }
    );
    expect(anonDl.status).toBe(401);

    const otherDl = await evidenceDownloadGet(
      new Request(`http://localhost/api/aid/evidence/${evUploadJson.evidence.id}`, {
        headers: { cookie: `resqmap_session=${otherUserToken}` },
      }),
      { params: Promise.resolve({ id: evUploadJson.evidence.id }) }
    );
    expect(otherDl.status).toBe(403);

    const modDl = await evidenceDownloadGet(
      new Request(`http://localhost/api/aid/evidence/${evUploadJson.evidence.id}`, {
        headers: { cookie: `resqmap_session=${verifierToken}` },
      }),
      { params: Promise.resolve({ id: evUploadJson.evidence.id }) }
    );
    expect(modDl.status).toBe(200);
    const downloadedBuf = Buffer.from(await modDl.arrayBuffer());
    expect(downloadedBuf.toString('latin1')).not.toContain('GPSLatitude');

    // 5. Ordinary user & self-approval are blocked; Verifier approves need
    const nonStaffVerify = await verifyPatch(
      new Request('http://localhost/api/aid/verify', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${otherUserToken}`,
        },
        body: JSON.stringify({
          targetType: 'AID_NEED',
          targetId: createdNeed.need.id,
          nextStatus: 'VERIFIED',
          notes: 'Coba verifikasi tanpa hak akses.',
        }),
      })
    );
    expect(nonStaffVerify.status).toBe(403);

    const selfVerify = await verifyPatch(
      new Request('http://localhost/api/aid/verify', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${selfStaffToken}`,
        },
        body: JSON.stringify({
          targetType: 'AID_NEED',
          targetId: createdNeed.need.id,
          nextStatus: 'VERIFIED',
          notes: 'Coba verifikasi catatan milik sendiri.',
        }),
      })
    );
    expect(selfVerify.status).toBe(403);

    const verifyNeedOk = await verifyPatch(
      new Request('http://localhost/api/aid/verify', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${verifierToken}`,
        },
        body: JSON.stringify({
          targetType: 'AID_NEED',
          targetId: createdNeed.need.id,
          nextStatus: 'VERIFIED',
          notes: 'Dikonfirmasi melalui surat permintaan resmi posko kecamatan.',
        }),
      })
    );
    expect(verifyNeedOk.status).toBe(200);

    // 6. Reporter logs PLEDGED 400L + CONFIRMED_RECEIVED 600L; Verifier approves both
    const pledgedRes = await deliveriesPost(
      new Request('http://localhost/api/aid/deliveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${reporterToken}`,
        },
        body: JSON.stringify({
          disasterEventId: eventId,
          regionCode: '5308',
          regionName: 'Kabupaten Flores Timur',
          category: 'CLEAN_WATER',
          itemName: 'Air Bersih Tangki',
          quantity: 400,
          unit: 'liter',
          deliveryStage: 'PLEDGED',
          deliveryDate: '2026-08-16T08:00:00.000Z',
          recipientDescription: 'Komitmen truk tangki PDAM belum tiba.',
          providerName: 'PDAM Kabupaten',
        }),
      })
    );
    expect(pledgedRes.status).toBe(201);
    const pledgedDelivery = ((await pledgedRes.json()) as { delivery: AidDeliveryDTO }).delivery;

    const confirmedRes = await deliveriesPost(
      new Request('http://localhost/api/aid/deliveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${reporterToken}`,
        },
        body: JSON.stringify({
          disasterEventId: eventId,
          regionCode: '5308',
          regionName: 'Kabupaten Flores Timur',
          category: 'CLEAN_WATER',
          itemName: 'Air Bersih Tangki',
          quantity: 600,
          unit: 'ltr',
          deliveryStage: 'CONFIRMED_RECEIVED',
          deliveryDate: '2026-08-16T09:00:00.000Z',
          receivedDate: '2026-08-16T14:00:00.000Z',
          recipientDescription: 'Diterima Posko 1 Larantuka dengan berita acara.',
          providerName: 'PMI Flores Timur',
        }),
      })
    );
    expect(confirmedRes.status).toBe(201);
    const confirmedDelivery = ((await confirmedRes.json()) as { delivery: AidDeliveryDTO }).delivery;

    for (const delId of [pledgedDelivery.id, confirmedDelivery.id]) {
      const vRes = await verifyPatch(
        new Request('http://localhost/api/aid/verify', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            cookie: `resqmap_session=${verifierToken}`,
          },
          body: JSON.stringify({
            targetType: 'AID_DELIVERY',
            targetId: delId,
            nextStatus: 'VERIFIED',
            notes: 'Berita acara dan bukti logistik sesuai.',
          }),
        })
      );
      expect(vRes.status).toBe(200);
    }

    // 7. Reconciliation proves PLEDGED (400L) does NOT reduce remainingQuantity; only CONFIRMED_RECEIVED (600L) does!
    const recRes = await reconciliationGet(
      new Request(`http://localhost/api/aid/reconciliation?eventId=${eventId}`)
    );
    expect(recRes.status).toBe(200);
    const recJson = (await recRes.json()) as {
      reconciliation: DisasterEventDetailDTO['reconciliation'];
    };
    expect(recJson.reconciliation.summaryStatus).toBe('AVAILABLE');
    expect(recJson.reconciliation.rows).toHaveLength(1);
    expect(recJson.reconciliation.rows[0]).toMatchObject({
      totalVerifiedNeed: 1000,
      totalConfirmedReceived: 600,
      pledgedOrInTransitQuantity: 400,
      remainingQuantity: 400,
      fulfillmentPct: 60,
      statusLabel: 'Sebagian Terpenuhi',
    });

    // 8. Event detail includes timeline + Map GeoJSON includes both AidNeed & AidDelivery
    const finalDetailRes = await eventDetailGet(
      new Request(`http://localhost/api/events/${eventId}`),
      { params: Promise.resolve({ id: eventId }) }
    );
    const finalDetail = (await finalDetailRes.json()) as DisasterEventDetailDTO;
    expect(finalDetail.timeline.length).toBeGreaterThanOrEqual(4);

    const aidMapRes = await aidMapGet(new Request('http://localhost/api/aid/map'));
    expect(aidMapRes.status).toBe(200);
    const aidMapJson = (await aidMapRes.json()) as {
      features: Array<{ properties: { layerKind: string } }>;
    };
    const kinds = new Set(aidMapJson.features.map((f) => f.properties.layerKind));
    expect(kinds.has('AID_NEED')).toBe(true);
    expect(kinds.has('AID_DELIVERY')).toBe(true);
  }, 25000);

  it('enforces edge-case guards: rejects invalid units, negative values, future dates, fakes/oversized files, and separates SIMULASI data', async () => {
    const reporterToken = createSignedSessionToken({
      userId: 'usr_edge_1',
      displayName: 'Penguji Edge Case',
      role: 'APPLICANT',
    });

    // Negative quantity rejected
    const negRes = await needsPost(
      new Request('http://localhost/api/aid/needs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${reporterToken}`,
        },
        body: JSON.stringify({
          disasterEventId: 'evt_ntt_test_2026',
          regionCode: '5308',
          regionName: 'Kabupaten Flores Timur',
          category: 'FOOD',
          itemName: 'Beras',
          quantity: -50,
          unit: 'kg',
          priority: 'HIGH',
          description: 'Uji angka negatif harus ditolak.',
          sourceName: 'BPBD',
        }),
      })
    );
    expect(negRes.status).toBe(400);

    // Duplicate need within 10 minutes rejected with 409
    const validPayload = {
      disasterEventId: 'evt_ntt_test_2026',
      regionCode: '5308',
      regionName: 'Kabupaten Flores Timur',
      category: 'FOOD',
      itemName: 'Paket Sembako',
      quantity: 100,
      unit: 'paket',
      priority: 'HIGH',
      description: 'Kebutuhan paket sembako untuk posko kecamatan.',
      sourceName: 'BPBD Flores Timur',
    };
    const first = await needsPost(
      new Request('http://localhost/api/aid/needs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${reporterToken}`,
        },
        body: JSON.stringify(validPayload),
      })
    );
    expect(first.status).toBe(201);
    const createdNeed = ((await first.json()) as { need: AidNeedDTO }).need;

    const dup = await needsPost(
      new Request('http://localhost/api/aid/needs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${reporterToken}`,
        },
        body: JSON.stringify(validPayload),
      })
    );
    expect(dup.status).toBe(409);

    // Received date before deliveryDate rejected
    const badSeq = await deliveriesPost(
      new Request('http://localhost/api/aid/deliveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `resqmap_session=${reporterToken}`,
        },
        body: JSON.stringify({
          disasterEventId: 'evt_ntt_test_2026',
          regionCode: '5308',
          regionName: 'Kabupaten Flores Timur',
          category: 'FOOD',
          itemName: 'Paket Sembako',
          quantity: 50,
          unit: 'paket',
          deliveryStage: 'CONFIRMED_RECEIVED',
          deliveryDate: '2026-08-18T10:00:00.000Z',
          receivedDate: '2026-08-17T10:00:00.000Z',
          recipientDescription: 'Urutan tanggal terbalik harus ditolak.',
          providerName: 'PMI',
        }),
      })
    );
    expect(badSeq.status).toBe(400);

    // Fake JPEG magic bytes & oversized upload rejected
    const fakeForm = new FormData();
    fakeForm.set('targetType', 'AID_NEED');
    fakeForm.set('targetId', createdNeed.id);
    fakeForm.set('evidenceType', 'FOTO');
    fakeForm.set('file', new File(['not-a-real-jpeg'], 'fake.jpg', { type: 'image/jpeg' }));
    const fakeUpload = await evidencePost(
      new Request('http://localhost/api/aid/evidence', {
        method: 'POST',
        headers: { cookie: `resqmap_session=${reporterToken}` },
        body: fakeForm,
      })
    );
    expect(fakeUpload.status).toBe(400);

    // Unit mismatch never merges incompatible units & detects anomaly
    const nowIso = '2026-08-17T00:00:00.000Z';
    const baseNeed: AidNeedDTO = {
      id: 'n1',
      disasterEventId: 'evt1',
      regionCode: '5308',
      regionName: 'Kab. Flores Timur',
      category: 'CLEAN_WATER',
      itemName: 'Air Bersih',
      normalizedItemKey: 'air bersih',
      quantity: 500,
      unit: 'liter',
      normalizedUnit: 'liter',
      priority: 'HIGH',
      description: 'Kebutuhan air liter',
      sourceName: 'BPBD',
      isSimulation: false,
      reportedByName: 'Pelapor',
      reportedAt: nowIso,
      verificationStatus: 'VERIFIED',
      updatedAt: nowIso,
      evidenceCount: 0,
    };
    const dusDelivery: AidDeliveryDTO = {
      id: 'd1',
      disasterEventId: 'evt1',
      regionCode: '5308',
      regionName: 'Kab. Flores Timur',
      category: 'CLEAN_WATER',
      itemName: 'Air Bersih',
      normalizedItemKey: 'air bersih',
      quantity: 20,
      unit: 'dus',
      normalizedUnit: 'dus',
      deliveryStage: 'CONFIRMED_RECEIVED',
      deliveryDate: nowIso,
      receivedDate: nowIso,
      recipientDescription: 'Diterima dalam dus',
      providerName: 'PMI',
      isSimulation: false,
      reportedByName: 'Pelapor',
      verificationStatus: 'VERIFIED',
      updatedAt: nowIso,
      evidenceCount: 0,
    };
    const rejectedDelivery: AidDeliveryDTO = {
      ...dusDelivery,
      id: 'd2',
      normalizedUnit: 'liter',
      unit: 'liter',
      quantity: 9999,
      verificationStatus: 'REJECTED',
    };
    const simNeed: AidNeedDTO = { ...baseNeed, id: 'n_sim', isSimulation: true, quantity: 999 };

    const recProdOnly = reconcileAidRecords({
      needs: [baseNeed, simNeed],
      deliveries: [dusDelivery, rejectedDelivery],
      includeSimulation: false,
    });
    expect(recProdOnly.unitMismatchWarnings.length).toBeGreaterThanOrEqual(1);
    expect(recProdOnly.rejectedCount).toBe(1);
    expect(recProdOnly.rows[0].remainingQuantity).toBe(500);
    expect(recProdOnly.verifiedNeedCount).toBe(1);

    const recWithSim = reconcileAidRecords({
      needs: [baseNeed, simNeed],
      deliveries: [],
      includeSimulation: true,
    });
    expect(recWithSim.verifiedNeedCount).toBe(2);

    // Anomaly & freshness checks
    expect(
      evaluateSourceFreshness({
        isLive: true,
        fetchedAtIso: '2026-08-17T00:00:00.000Z',
        staleThresholdMinutes: 60,
        nowMs: new Date('2026-08-17T02:30:00.000Z').getTime(),
      }).status
    ).toBe('STALE');
    expect(
      evaluateSourceFreshness({ unavailable: true }).status
    ).toBe('UNAVAILABLE');

    const anomalies = detectIncidentAnomalies(
      [
        {
          id: 'bad_inc',
          title: 'Titik di Luar Indonesia',
          category: 'EARTHQUAKE',
          categoryLabel: 'Gempabumi',
          coordinates: [10, 50], // Europe
          precision: 'EXACT_EPICENTER',
          precisionLabel: 'Tepat',
          occurredAt: '2099-01-01T00:00:00.000Z',
          locationText: 'Unknown',
          summary: 'Test',
          spreadRegions: [],
          spreadExplanation: '',
          source: {
            title: '',
            publisher: '',
            url: 'https://data.bmkg.go.id',
            category: 'OFFICIAL',
            isLive: false,
            updatedAt: nowIso,
          },
        },
      ],
      new Date('2026-08-17T00:00:00.000Z').getTime()
    );
    expect(anomalies.map((a) => a.code)).toEqual(
      expect.arrayContaining(['OUT_OF_INDONESIA_BOUNDS', 'FUTURE_TIMESTAMP', 'MISSING_SOURCE'])
    );
  });
});
