import { beforeEach, describe, expect, it } from 'vitest';
import { POST as sessionPost } from '@/app/api/auth/session/route';
import { GET as reconciliationGet } from '@/app/api/aid/reconciliation/route';
import { POST as needsPost } from '@/app/api/aid/needs/route';
import { POST as deliveriesPost } from '@/app/api/aid/deliveries/route';
import { POST as evidencePost } from '@/app/api/aid/evidence/route';
import { GET as evidenceDownloadGet } from '@/app/api/aid/evidence/[id]/route';
import { GET as verifyGet, POST as verifyPost } from '@/app/api/aid/verify/route';
import { resetAidStoreForTests } from '@/lib/aid-store';
import { getTestEmailsForTests, resetTestEmailsForTests } from '@/lib/email-delivery';
import { resetIdempotencyStore } from '@/lib/idempotency';
import { resetUserAuthStoreForTests } from '@/lib/user-auth-store';
import type { AidReconciliationSummaryDTO } from '@/types/aid';

// Minimal valid 1x1 PNG buffer (matches magic bytes)
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

describe('Cross-Platform Mobile + Shared Backend E2E Lifecycle', () => {
  const EVENT_ID = 'ev-cross-platform-ntt';

  beforeEach(() => {
    resetIdempotencyStore();
    resetUserAuthStoreForTests();
    resetTestEmailsForTests();
    resetAidStoreForTests([
      {
        id: EVENT_ID,
        name: 'Gempabumi Flores NTT Agustus 2026',
        type: 'EARTHQUAKE',
        nature: 'GEOLOGICAL',
        occurredAt: '2026-08-14T02:15:00.000Z',
        description: 'Uji lintas platform web dan mobile.',
        impacts: [],
        stats: [],
      },
    ]);
    process.env.RESQMAP_SESSION_SECRET = 'test_resqmap_session_secret_32_characters_minimum!';
    process.env.MODERATION_REVIEWER_KEY = 'reviewer_cross_platform_key_123';
  });

  it('completes mobile OTP login -> idempotent need & delivery + multipart photo -> anti-self-approval -> moderator verification -> SI reconciliation', async () => {
    // 1. Mobile applicant OTP signup + Bearer login via real HTTP Route Handler
    const otpReqRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register_request_otp',
          displayName: 'Relawan Mobile NTT',
          email: 'relawan.mobile@resqmap.id',
          password: 'PasswordKuat!2026',
          clientType: 'mobile',
        }),
      })
    );
    expect(otpReqRes.status).toBe(200);
    const sentEmails = getTestEmailsForTests();
    expect(sentEmails).toHaveLength(1);
    const otpMatch = /\b(\d{6})\b/.exec(sentEmails[0]!.text);
    expect(otpMatch?.[1]).toBeTruthy();

    const regConfirmRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register_confirm_otp',
          displayName: 'Relawan Mobile NTT',
          email: 'relawan.mobile@resqmap.id',
          password: 'PasswordKuat!2026',
          otpCode: otpMatch![1],
          clientType: 'mobile',
        }),
      })
    );
    expect(regConfirmRes.status).toBe(200);
    const regConfirmJson = (await regConfirmRes.json()) as {
      authenticated: boolean;
      sessionToken?: string;
    };
    expect(regConfirmJson.authenticated).toBe(true);
    expect(regConfirmJson.sessionToken).toBeTruthy();

    const applicantLogin = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          email: 'relawan.mobile@resqmap.id',
          password: 'PasswordKuat!2026',
          clientType: 'mobile',
        }),
      })
    );
    expect(applicantLogin.status).toBe(200);
    const { sessionToken: mobileApplicantToken } = (await applicantLogin.json()) as {
      sessionToken: string;
    };
    expect(mobileApplicantToken).toBeTruthy();

    // 2. Idempotent Need submission from Mobile (1000 liter Air Bersih) + retry replay check
    const needPayload = {
      disasterEventId: EVENT_ID,
      regionCode: '53',
      regionName: 'Nusa Tenggara Timur',
      category: 'CLEAN_WATER',
      itemName: 'Air Bersih',
      quantity: 1000,
      unit: 'liter',
      priority: 'CRITICAL',
      description: 'Kebutuhan air bersih mendesak untuk pengungsi Flores Timur.',
      sourceName: 'Posko Lapangan Wulanggitang',
    };

    const needCreate1 = await needsPost(
      new Request('http://localhost/api/aid/needs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mobileApplicantToken}`,
          'X-Idempotency-Key': 'mob-e2e-need-0001',
        },
        body: JSON.stringify(needPayload),
      })
    );
    expect(needCreate1.status).toBe(201);
    const needBody1 = (await needCreate1.json()) as { need: { id: string } };

    // Retry with exact same X-Idempotency-Key must replay, NOT duplicate
    const needReplay = await needsPost(
      new Request('http://localhost/api/aid/needs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mobileApplicantToken}`,
          'X-Idempotency-Key': 'mob-e2e-need-0001',
        },
        body: JSON.stringify(needPayload),
      })
    );
    expect(needReplay.status).toBe(201);
    expect(needReplay.headers.get('X-Idempotency-Replayed')).toBe('true');

    // 3. Idempotent Confirmed Delivery (1,500,000 ml -> 1,500 liter) + Pledged Delivery (300 liter)
    const deliveryPayload = {
      disasterEventId: EVENT_ID,
      regionCode: '53',
      regionName: 'Nusa Tenggara Timur',
      category: 'CLEAN_WATER',
      itemName: 'Air Bersih',
      quantity: 1_500_000,
      unit: 'ml',
      deliveryStage: 'CONFIRMED_RECEIVED',
      deliveryDate: '2026-08-15T08:00:00.000Z',
      receivedDate: '2026-08-15T10:00:00.000Z',
      recipientDescription: 'Diterima Posko Wulanggitang lengkap tanda tangan.',
      providerName: 'PMI Provinsi NTT',
    };

    const delivCreate = await deliveriesPost(
      new Request('http://localhost/api/aid/deliveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mobileApplicantToken}`,
          'X-Idempotency-Key': 'mob-e2e-deliv-0001',
        },
        body: JSON.stringify(deliveryPayload),
      })
    );
    expect(delivCreate.status).toBe(201);
    const { delivery } = (await delivCreate.json()) as { delivery: { id: string } };

    const delivReplay = await deliveriesPost(
      new Request('http://localhost/api/aid/deliveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mobileApplicantToken}`,
          'X-Idempotency-Key': 'mob-e2e-deliv-0001',
        },
        body: JSON.stringify(deliveryPayload),
      })
    );
    expect(delivReplay.headers.get('X-Idempotency-Replayed')).toBe('true');

    // Pledged delivery should NEVER reduce unmet need even when verified
    const pledgedRes = await deliveriesPost(
      new Request('http://localhost/api/aid/deliveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mobileApplicantToken}`,
          'X-Idempotency-Key': 'mob-e2e-pledge-0001',
        },
        body: JSON.stringify({
          ...deliveryPayload,
          quantity: 300,
          unit: 'liter',
          deliveryStage: 'PLEDGED',
        }),
      })
    );
    expect(pledgedRes.status).toBe(201);
    const { delivery: pledgedDelivery } = (await pledgedRes.json()) as {
      delivery: { id: string };
    };

    // 4. Multipart photo evidence upload from Mobile Bearer token
    const formData = new FormData();
    formData.append('targetType', 'AID_DELIVERY');
    formData.append('targetId', delivery.id);
    formData.append('evidenceType', 'FOTO_SERAH_TERIMA');
    formData.append('privacyLevel', 'RESTRICTED_VERIFIER');
    formData.append('file', new File([TINY_PNG], 'serah-terima.png', { type: 'image/png' }));

    const evUpload = await evidencePost(
      new Request('http://localhost/api/aid/evidence', {
        method: 'POST',
        headers: { Authorization: `Bearer ${mobileApplicantToken}` },
        body: formData,
      })
    );
    expect(evUpload.status).toBe(201);
    const { evidence } = (await evUpload.json()) as { evidence: { id: string } };

    // Unauthenticated preview must remain blocked (401)
    const anonPreview = await evidenceDownloadGet(
      new Request(`http://localhost/api/aid/evidence/${evidence.id}?preview=1`),
      { params: Promise.resolve({ id: evidence.id }) }
    );
    expect(anonPreview.status).toBe(401);

    // Authorized uploader/verifier inline preview returns inline PNG with nosniff + private, no-store
    const authPreview = await evidenceDownloadGet(
      new Request(`http://localhost/api/aid/evidence/${evidence.id}?preview=1`, {
        headers: { Authorization: `Bearer ${mobileApplicantToken}` },
      }),
      { params: Promise.resolve({ id: evidence.id }) }
    );
    expect(authPreview.status).toBe(200);
    expect(authPreview.headers.get('Content-Type')).toBe('image/png');
    expect(authPreview.headers.get('Content-Disposition')).toContain('inline;');
    expect(authPreview.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(authPreview.headers.get('Cache-Control')).toBe('private, no-store');

    // Default evidence download without ?preview=1 keeps attachment disposition
    const authDownload = await evidenceDownloadGet(
      new Request(`http://localhost/api/aid/evidence/${evidence.id}`, {
        headers: { Authorization: `Bearer ${mobileApplicantToken}` },
      }),
      { params: Promise.resolve({ id: evidence.id }) }
    );
    expect(authDownload.status).toBe(200);
    expect(authDownload.headers.get('Content-Disposition')).toContain('attachment;');

    // 5. Before human verification, reconciliation MUST say insufficient data
    const recBefore = await reconciliationGet(
      new Request(`http://localhost/api/aid/reconciliation?eventId=${EVENT_ID}`)
    );
    const recBeforeJson = (await recBefore.json()) as {
      reconciliation: AidReconciliationSummaryDTO;
    };
    expect(recBeforeJson.reconciliation.summaryStatus).toBe('INSUFFICIENT_DATA');

    // 6. Applicant cannot approve their own records (RBAC blocks at 403)
    const applicantVerifyAttempt = await verifyPost(
      new Request('http://localhost/api/aid/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mobileApplicantToken}`,
        },
        body: JSON.stringify({
          targetType: 'AID_NEED',
          targetId: needBody1.need.id,
          nextStatus: 'VERIFIED',
          notes: 'Mencoba menyetujui pengajuan sendiri.',
        }),
      })
    );
    expect(applicantVerifyAttempt.status).toBe(403);

    // 7. Staff Verifier logs in on Mobile and verifies all 3 records
    const modLogin = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          displayName: 'Verifikator BNPB Regional',
          role: 'MODERATOR',
          accessKey: process.env.MODERATION_REVIEWER_KEY,
          clientType: 'mobile',
        }),
      })
    );
    expect(modLogin.status).toBe(200);
    const { sessionToken: modToken } = (await modLogin.json()) as { sessionToken: string };

    for (const [targetType, targetId] of [
      ['AID_NEED', needBody1.need.id],
      ['AID_DELIVERY', delivery.id],
      ['AID_DELIVERY', pledgedDelivery.id],
    ] as const) {
      const verifyRes = await verifyPost(
        new Request('http://localhost/api/aid/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${modToken}`,
          },
          body: JSON.stringify({
            targetType,
            targetId,
            nextStatus: 'VERIFIED',
            notes: 'Bukti foto & berita acara posko valid.',
          }),
        })
      );
      expect(verifyRes.status).toBe(200);
    }

    // 8. Final Reconciliation proves deterministic SI scaling (1,500,000 ml = 1,500 liter vs 1,000 liter need)
    const recAfter = await reconciliationGet(
      new Request(`http://localhost/api/aid/reconciliation?eventId=${EVENT_ID}`)
    );
    const recAfterJson = (await recAfter.json()) as {
      reconciliation: AidReconciliationSummaryDTO;
    };
    const row = recAfterJson.reconciliation.rows[0];
    expect(row).toBeDefined();
    expect(row.normalizedUnit).toBe('liter');
    expect(row.totalVerifiedNeed).toBe(1000);
    expect(row.totalConfirmedReceived).toBe(1500);
    expect(row.pledgedOrInTransitQuantity).toBe(300);
    expect(row.remainingQuantity).toBe(0);
    expect(row.surplusQuantity).toBe(500);
    expect(row.fulfillmentPct).toBe(100);
  });

  it('rejects invalid evidence uploads, prevents moderator self-approval, and preserves audit history across status transitions', async () => {
    const modLoginA = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          displayName: 'Moderator Satu',
          role: 'MODERATOR',
          accessKey: process.env.MODERATION_REVIEWER_KEY,
          clientType: 'mobile',
        }),
      })
    );
    const { sessionToken: modTokenA } = (await modLoginA.json()) as { sessionToken: string };

    const modLoginB = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          displayName: 'Moderator Dua',
          role: 'MODERATOR',
          accessKey: process.env.MODERATION_REVIEWER_KEY,
          clientType: 'mobile',
        }),
      })
    );
    const { sessionToken: modTokenB } = (await modLoginB.json()) as { sessionToken: string };

    // Moderator A creates a need record
    const needRes = await needsPost(
      new Request('http://localhost/api/aid/needs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${modTokenA}`,
        },
        body: JSON.stringify({
          disasterEventId: EVENT_ID,
          regionCode: '53',
          regionName: 'Nusa Tenggara Timur',
          category: 'SHELTER',
          itemName: 'Tenda Darurat',
          quantity: 25,
          unit: 'unit',
          priority: 'HIGH',
          description: 'Kebutuhan tenda darurat untuk keluarga terdampak gempa.',
          sourceName: 'BPBD Flores Timur',
        }),
      })
    );
    expect(needRes.status).toBe(201);
    const { need } = (await needRes.json()) as { need: { id: string } };

    // 1. Invalid spoofed image (executable/plain-text bytes disguised as .jpg) MUST be rejected
    const badForm = new FormData();
    badForm.append('targetType', 'AID_NEED');
    badForm.append('targetId', need.id);
    badForm.append('evidenceType', 'FOTO_LAPANGAN');
    badForm.append(
      'file',
      new File([Buffer.from('MZ_SPOOFED_BINARY_NOT_A_JPEG')], 'malware.jpg', {
        type: 'image/jpeg',
      })
    );
    const badUploadRes = await evidencePost(
      new Request('http://localhost/api/aid/evidence', {
        method: 'POST',
        headers: { Authorization: `Bearer ${modTokenA}` },
        body: badForm,
      })
    );
    expect(badUploadRes.status).toBe(400);

    // 2. Self-approval guard: Moderator A cannot approve their own submission
    const selfVerifyRes = await verifyPost(
      new Request('http://localhost/api/aid/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${modTokenA}`,
        },
        body: JSON.stringify({
          targetType: 'AID_NEED',
          targetId: need.id,
          nextStatus: 'VERIFIED',
          notes: 'Mencoba menyetujui pengajuan sendiri.',
        }),
      })
    );
    expect(selfVerifyRes.status).toBe(403);
    const selfVerifyJson = (await selfVerifyRes.json()) as { error: { code: string } };
    expect(selfVerifyJson.error.code).toBe('SELF_APPROVAL_FORBIDDEN');

    // 3. Status transitions by Moderator B: UNVERIFIED -> NEEDS_REVISION -> VERIFIED -> REJECTED
    for (const [nextStatus, notes] of [
      ['NEEDS_REVISION', 'Mohon lengkapi surat posko sebelum disahkan.'],
      ['VERIFIED', 'Dokumen posko sudah dilengkapi dan sah.'],
      ['REJECTED', 'Ditemukan duplikasi pencatatan laporan pada tanggal yang sama.'],
    ] as const) {
      const transitionRes = await verifyPost(
        new Request('http://localhost/api/aid/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${modTokenB}`,
          },
          body: JSON.stringify({
            targetType: 'AID_NEED',
            targetId: need.id,
            nextStatus,
            notes,
          }),
        })
      );
      expect(transitionRes.status).toBe(200);

      const recCheck = await reconciliationGet(
        new Request(`http://localhost/api/aid/reconciliation?eventId=${EVENT_ID}`)
      );
      const recJson = (await recCheck.json()) as {
        reconciliation: AidReconciliationSummaryDTO;
      };
      if (nextStatus === 'VERIFIED') {
        expect(recJson.reconciliation.summaryStatus).toBe('AVAILABLE');
        expect(recJson.reconciliation.verifiedNeedCount).toBe(1);
      } else {
        expect(recJson.reconciliation.summaryStatus).toBe('INSUFFICIENT_DATA');
        expect(recJson.reconciliation.verifiedNeedCount).toBe(0);
      }
    }

    // 4. Immutable audit trail contains all 3 transitions
    const queueRes = await verifyGet(
      new Request('http://localhost/api/aid/verify', {
        headers: { Authorization: `Bearer ${modTokenB}` },
      })
    );
    expect(queueRes.status).toBe(200);
    const queueJson = (await queueRes.json()) as {
      auditTrail: Array<{ needId?: string; previousStatus: string; newStatus: string }>;
    };
    const transitions = queueJson.auditTrail.filter((a) => a.needId === need.id);
    expect(transitions.length).toBe(3);
  });
});
