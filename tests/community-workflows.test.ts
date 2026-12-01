import { describe, it, expect, beforeEach } from 'vitest';
import { createSignedSessionToken } from '@/lib/donation-auth';
import {
  applyAccountEnforcement,
  attemptCommunityAuditMutation,
  computeCommunityQualityMetrics,
  decideCommunityAppeal,
  getApprovedCommunityMapGeoJson,
  getCommunityEvidenceForDownload,
  getCommunityModerationOverview,
  getPublicCommunityReportDetail,
  listPublicCommunityReports,
  moderateCommunityReport,
  resetCommunityStoreForTests,
  submitCommunityAppeal,
  submitCommunityReport,
  uploadCommunityEvidence,
  verifyReportClaim,
} from '@/lib/community-store';
import { GET as reportsGet, POST as reportsPost } from '@/app/api/community/reports/route';
import { GET as modOverviewGet } from '@/app/api/community/moderation/overview/route';
import { PATCH as modReportPatch } from '@/app/api/community/moderation/reports/[id]/route';
import { GET as modEnforcementGet } from '@/app/api/community/moderation/enforcement/route';

const JPG_MAGIC = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('field-photo-bytes')]);

describe('Community Trust & Safety — Authorization, Lifecycle, Appeals, Audit & Metrics', () => {
  beforeEach(() => {
    resetCommunityStoreForTests();
  });

  it('Authorization: rejects anonymous submission, blocks ordinary user approval, blocks self-approval, and hides internal moderation notes', async () => {
    // 1. Anonymous POST -> 401
    const anonPost = await reportsPost(
      new Request('http://localhost/api/community/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'ROAD_ACCESS',
          title: 'Jalan Rusak Akibat Banjir',
          description: 'Jalan utama desa terendam air setinggi 60 cm sejak pagi hari.',
          provinceCode: '11',
          provinceName: 'Aceh',
          regencyName: 'Kab. Aceh Tamiang',
          honestyConfirmed: true,
        }),
      })
    );
    expect(anonPost.status).toBe(401);

    // 2. Ordinary user submits report -> starts as PENDING (NOT public)
    const userToken = createSignedSessionToken({
      userId: 'usr_warga_1',
      displayName: 'Warga Satu',
      role: 'APPLICANT',
    });
    const modToken = createSignedSessionToken({
      userId: 'mod_petugas_1',
      displayName: 'Petugas Moderasi',
      role: 'MODERATOR',
    });

    const userPost = await reportsPost(
      new Request('http://localhost/api/community/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: `bismillah_session=${userToken}`,
        },
        body: JSON.stringify({
          category: 'ROAD_ACCESS',
          title: 'Jembatan Kayu Desa Terputus Banjir',
          description: 'Jembatan kayu penghubung dua dusun terputus arus banjir sejak pukul 07.00 WIB.',
          provinceCode: '11',
          provinceName: 'Aceh',
          regencyName: 'Kab. Aceh Tamiang',
          villageName: 'Desa Sukamaju',
          honestyConfirmed: true,
        }),
      })
    );
    expect(userPost.status).toBe(201);
    const created = (await userPost.json()) as { report: { id: string; moderationStatus: string } };
    expect(created.report.moderationStatus).toBe('PENDING');

    // Public feed remains empty before human approval
    const publicBefore = await reportsGet(new Request('http://localhost/api/community/reports'));
    const publicBeforeJson = (await publicBefore.json()) as { totalCount: number };
    expect(publicBeforeJson.totalCount).toBe(0);

    // 3. Ordinary user cannot access moderation overview or approve report -> 403
    const userModOverview = await modOverviewGet(
      new Request('http://localhost/api/community/moderation/overview', {
        headers: { cookie: `bismillah_session=${userToken}` },
      })
    );
    expect(userModOverview.status).toBe(403);

    const userApproveAttempt = await modReportPatch(
      new Request(`http://localhost/api/community/moderation/reports/${created.report.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `bismillah_session=${userToken}`,
        },
        body: JSON.stringify({
          action: 'DECIDE_STATUS',
          nextStatus: 'APPROVED',
          reason: 'Coba setujui sendiri',
        }),
      }),
      { params: Promise.resolve({ id: created.report.id }) }
    );
    expect(userApproveAttempt.status).toBe(403);

    // 4. Even if submitter is moderator, self-approval is strictly blocked!
    const selfModRes = moderateCommunityReport({
      reportId: created.report.id,
      moderatorId: 'usr_warga_1',
      moderatorRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Self approval attempt',
    });
    expect(selfModRes.ok).toBe(false);
    if (!selfModRes.ok) expect(selfModRes.code).toBe('SELF_APPROVAL_FORBIDDEN');

    // 5. Ordinary user cannot view another user's violation history -> 403
    const otherUserViolation = await modEnforcementGet(
      new Request('http://localhost/api/community/moderation/enforcement?userId=usr_other', {
        headers: { cookie: `bismillah_session=${userToken}` },
      })
    );
    expect(otherUserViolation.status).toBe(403);

    // 6. Moderator accesses overview -> 200; approves report WITH private internalNotes -> public detail hides internalNotes
    const modOverviewOk = await modOverviewGet(
      new Request('http://localhost/api/community/moderation/overview', {
        headers: { cookie: `bismillah_session=${modToken}` },
      })
    );
    expect(modOverviewOk.status).toBe(200);

    const modApprove = moderateCommunityReport({
      reportId: created.report.id,
      moderatorId: 'mod_petugas_1',
      moderatorRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Terverifikasi melalui laporan BPBD kecamatan.',
      internalNotes: 'RAHASIA_INTERNAL: konfirmasi telepon camat pukul 09.15',
      externalSourceReferences: 'BPBD Aceh Tamiang',
    });
    expect(modApprove.ok).toBe(true);

    const detailRes = getPublicCommunityReportDetail(created.report.id, null);
    expect(detailRes.ok).toBe(true);
    if (detailRes.ok) {
      const serialized = JSON.stringify(detailRes.detail);
      expect(serialized).not.toContain('RAHASIA_INTERNAL');
      expect(serialized).not.toContain('usr_warga_1');
      expect(serialized).not.toContain('mod_petugas_1');
      expect(detailRes.detail.sourceKind).toBe('COMMUNITY_SUBMITTED');
    }
  });

  it('Full Workflow: submission -> private evidence -> claim verification -> needs_more_info -> approval -> appeal -> status correction -> immutable audit & map layer', () => {
    const sub = submitCommunityReport({
      submitterUserId: 'usr_pelapor',
      submitterRole: 'APPLICANT',
      category: 'EVACUATION_SHELTER',
      title: 'Posko Balai Desa Membutuhkan Selimut',
      description: 'Balai desa menampung warga terdampak banjir sejak pagi hari dengan persediaan selimut terbatas.',
      provinceCode: '11',
      provinceName: 'Aceh',
      regencyName: 'Kab. Aceh Tamiang',
      villageName: 'Desa Pematang',
      claims: [
        'Balai desa beroperasi sebagai posko pengungsian sementara',
        'Terdapat kekurangan selimut dan alas tidur untuk pengungsi',
      ],
      honestyConfirmed: true,
    });
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;

    const ev = uploadCommunityEvidence({
      reportId: sub.report.id,
      submitterUserId: 'usr_pelapor',
      filename: 'foto-balai-desa.jpg',
      mimeType: 'image/jpeg',
      buffer: JPG_MAGIC,
    });
    expect(ev.ok).toBe(true);
    if (!ev.ok) return;

    // Unapproved evidence is NOT downloadable by anonymous public or other users
    const anonEv = getCommunityEvidenceForDownload(null, ev.evidence.id);
    expect(anonEv.ok).toBe(false);
    if (!anonEv.ok) expect(anonEv.status).toBe(401);

    const otherEv = getCommunityEvidenceForDownload(
      { userId: 'usr_stranger', displayName: 'Stranger', role: 'APPLICANT', iat: 1, exp: 9999999999 },
      ev.evidence.id
    );
    expect(otherEv.ok).toBe(false);
    if (!otherEv.ok) expect(otherEv.status).toBe(403);

    // Moderator requests more info -> remains non-public
    const needInfo = moderateCommunityReport({
      reportId: sub.report.id,
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
      nextStatus: 'NEEDS_MORE_INFORMATION',
      reason: 'Mohon konfirmasi jumlah keluarga di posko.',
    });
    expect(needInfo.ok).toBe(true);
    expect(listPublicCommunityReports()).toHaveLength(0);

    // Moderator verifies claims selectively (claim 1 CONFIRMED, claim 2 UNVERIFIED -> PARTIALLY_CONFIRMED)
    const overviewBefore = getCommunityModerationOverview();
    const claims = overviewBefore.claimsByReport[sub.report.id];
    expect(claims).toHaveLength(2);

    verifyReportClaim({
      reportId: sub.report.id,
      claimId: claims[0].id,
      status: 'CONFIRMED',
      evidenceReference: ev.evidence.id,
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
    });
    verifyReportClaim({
      reportId: sub.report.id,
      claimId: claims[1].id,
      status: 'UNVERIFIED',
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
    });

    // Reject first, then user appeals, then moderator accepts appeal & approves report
    moderateCommunityReport({
      reportId: sub.report.id,
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
      nextStatus: 'REJECTED',
      reason: 'Menunggu konfirmasi jumlah pengungsi.',
    });

    const appeal = submitCommunityAppeal({
      reportId: sub.report.id,
      appellantUserId: 'usr_pelapor',
      reason: 'Jumlah pengungsi telah dikonfirmasi 35 KK oleh perangkat desa setempat.',
    });
    expect(appeal.ok).toBe(true);
    if (!appeal.ok) return;

    const appealDec = decideCommunityAppeal({
      appealId: appeal.appeal.id,
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
      status: 'ACCEPTED',
      decisionNotes: 'Banding diterima untuk verifikasi lanjutan.',
    });
    expect(appealDec.ok).toBe(true);

    const approved = moderateCommunityReport({
      reportId: sub.report.id,
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Posko terkonfirmasi aktif; kebutuhan selimut masih menunggu verifikasi lanjutan.',
      approveEvidenceIds: [ev.evidence.id],
    });
    expect(approved.ok).toBe(true);
    if (approved.ok) {
      expect(approved.report.verificationLabel).toBe('PARTIALLY_CONFIRMED');
    }

    // Approved evidence is now downloadable publicly
    const publicEv = getCommunityEvidenceForDownload(null, ev.evidence.id);
    expect(publicEv.ok).toBe(true);

    // Approved report appears in separate general-location GeoJSON map layer
    const mapGeo = getApprovedCommunityMapGeoJson();
    expect(mapGeo.features).toHaveLength(1);
    expect(mapGeo.features[0].properties?.sourceKind).toBe('COMMUNITY_SUBMITTED');

    // Post-publication status correction preserves audit history
    const correction = moderateCommunityReport({
      reportId: sub.report.id,
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      verificationLabel: 'CONFIRMED',
      reason: 'Pembaruan: kebutuhan selimut telah dikonfirmasi petugas lapangan.',
      correctionNotice: 'Pembaruan status dari Terkonfirmasi Sebagian menjadi Terkonfirmasi penuh.',
    });
    expect(correction.ok).toBe(true);

    const detail = getPublicCommunityReportDetail(sub.report.id, null);
    expect(detail.ok).toBe(true);
    if (detail.ok) {
      expect(detail.detail.correctionNotice).toContain('Terkonfirmasi penuh');
      expect(detail.detail.timeline.length).toBeGreaterThanOrEqual(5);
    }

    // Audit history is strictly immutable
    expect(() => attemptCommunityAuditMutation()).toThrow(/COMMUNITY_AUDIT_IMMUTABLE/);

    // Account enforcement requires human moderator & blocks permanent suspension for non-ADMIN
    const modPermAttempt = applyAccountEnforcement({
      targetUserId: 'usr_pelapor',
      action: 'PERMANENT_SUSPENSION',
      violationCategory: 'REPEATED_SPAM',
      reason: 'Test boundary',
      moderatorId: 'mod_1',
      moderatorRole: 'MODERATOR',
    });
    expect(modPermAttempt.ok).toBe(false);
    if (!modPermAttempt.ok) expect(modPermAttempt.status).toBe(403);

    // Quality metrics track evidence coverage, corrections, and appeal acceptance (no likes/viral metrics)
    const metrics = computeCommunityQualityMetrics();
    expect(metrics.totalReports).toBe(1);
    expect(metrics.approvedReports).toBe(1);
    expect(metrics.evidenceCoveragePct).toBe(100);
    expect(metrics.postPublicationCorrections).toBe(1);
    expect(metrics.appealAcceptanceRatePct).toBe(100);
  });
});
