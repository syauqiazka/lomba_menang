import { describe, it, expect, beforeEach } from 'vitest';
import {
  runAutomatedSafetyPipeline,
  scanEvidenceBufferForSafety,
} from '@/lib/community-safety';
import {
  resetCommunityStoreForTests,
  submitCommunityReport,
  uploadCommunityEvidence,
} from '@/lib/community-store';

const PNG_MAGIC = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('normal-disaster-photo-payload'),
]);

describe('Community Automated Safety Checks — Fundraising, Misinformation & Privacy', () => {
  beforeEach(() => {
    resetCommunityStoreForTests();
  });

  it('Fundraising tests: detects bank account, QRIS text/image, e-wallet, donation link, indirect transfer, while allowing unrelated numbers', () => {
    // 1. Bank account request
    const bankRes = runAutomatedSafetyPipeline({
      title: 'Bantuan Warga Terdampak',
      description: 'Mohon transfer ke rekening BCA 1234567890 untuk pembelian air bersih.',
    });
    expect(bankRes.restrictedQueue).toBe(true);
    expect(bankRes.checks.find((c) => c.checkName === 'FUNDRAISING_CHECK')?.result).toBe(
      'FUNDRAISING_RESTRICTED'
    );

    // 2. QRIS reference in text & QRIS payload in uploaded image
    const qrisText = runAutomatedSafetyPipeline({
      title: 'Posko Warga',
      description: 'Silakan scan QRIS untuk membantu kebutuhan pengungsi hari ini.',
    });
    expect(qrisText.restrictedQueue).toBe(true);

    const qrisImgBuffer = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('00020101021126580011ID.CO.QRIS.WWW'),
    ]);
    const qrisScan = scanEvidenceBufferForSafety({
      filename: 'foto-posko.png',
      mimeType: 'image/png',
      buffer: qrisImgBuffer,
    });
    expect(qrisScan.validFile).toBe(true);
    expect(qrisScan.hasQrisMarker).toBe(true);

    // 3. E-wallet request
    const ewallet = runAutomatedSafetyPipeline({
      title: 'Butuh Bantuan',
      description: 'Kirim bantuan via GoPay 081234567890 untuk warga desa.',
    });
    expect(ewallet.restrictedQueue).toBe(true);

    // 4. Unauthorized donation link
    const link = runAutomatedSafetyPipeline({
      title: 'Kondisi Banjir',
      description: 'Lihat kondisi di sini dan bantu melalui https://kitabisa.com/bantuan-desa.',
    });
    expect(link.restrictedQueue).toBe(true);

    // 5. Indirect request to transfer money
    const indirect = runAutomatedSafetyPipeline({
      title: 'Kebutuhan Darurat',
      description: 'Bagi yang ingin menyalurkan dana silakan DM untuk rekening atau hubungi WA untuk kirim dana.',
    });
    expect(indirect.restrictedQueue).toBe(true);

    // 6. Normal report containing unrelated numbers (NO false positive!)
    const normalNumbers = runAutomatedSafetyPipeline({
      title: 'Genangan Air 150 cm Memutus Jalan Kecamatan',
      description:
        'Terjadi banjir setinggi 150 cm sejak pukul 06.30 WIB di KM 12 jalan lintas provinsi. Sebanyak 120 KK atau sekitar 430 jiwa mengungsi ke balai desa RT 04 dengan kebutuhan air bersih dan selimut.',
      optionalReferenceUrl: 'https://bpbd.acehprov.go.id/laporan-harian',
    });
    expect(normalNumbers.restrictedQueue).toBe(false);
    expect(normalNumbers.checks.find((c) => c.checkName === 'FUNDRAISING_CHECK')?.result).toBe('PASS');
  });

  it('Misinformation tests: flags unsupported casualties, false evacuation orders, duplicate photos, while handling incomplete evidence proportionally', () => {
    // 1. Unsupported extraordinary casualty claim
    const casualty = runAutomatedSafetyPipeline({
      title: 'Bencana Besar',
      description: 'Dilaporkan 500 meninggal akibat banjir bandang semalam di lembah.',
    });
    expect(casualty.checks.find((c) => c.checkName === 'MISINFORMATION_CHECK')?.result).toBe(
      'POTENTIALLY_MISLEADING'
    );

    // 2. False/unverified evacuation order
    const evac = runAutomatedSafetyPipeline({
      title: 'Peringatan',
      description: 'Perintah evakuasi resmi wajib mengungsi sekarang juga karena tsunami pasti menghantam malam ini.',
    });
    expect(evac.flagForHumanReview).toBe(true);
    expect(evac.checks.find((c) => c.checkName === 'MISINFORMATION_CHECK')?.result).toBe(
      'POTENTIALLY_MISLEADING'
    );

    // 3. Duplicate disaster photograph detected via SHA-256 across reports
    const r1 = submitCommunityReport({
      submitterUserId: 'usr_a',
      submitterRole: 'APPLICANT',
      category: 'ROAD_ACCESS',
      title: 'Jalan Desa Ambles Setelah Hujan',
      description: 'Jalan penghubung antarkecamatan ambles sepanjang 15 meter setelah hujan deras.',
      provinceCode: '32',
      provinceName: 'Jawa Barat',
      regencyName: 'Kab. Sumedang',
      honestyConfirmed: true,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const ev1 = uploadCommunityEvidence({
      reportId: r1.report.id,
      submitterUserId: 'usr_a',
      filename: 'jalan-ambles.png',
      mimeType: 'image/png',
      buffer: PNG_MAGIC,
    });
    expect(ev1.ok).toBe(true);
    if (!ev1.ok) return;
    expect(ev1.evidence.isDuplicateImage).toBe(false);

    const r2 = submitCommunityReport({
      submitterUserId: 'usr_b',
      submitterRole: 'APPLICANT',
      category: 'ROAD_ACCESS',
      title: 'Laporan Lokasi Lain dengan Foto Sama',
      description: 'Kondisi jalan rusak berat di kecamatan sebelah pasca hujan semalam.',
      provinceCode: '32',
      provinceName: 'Jawa Barat',
      regencyName: 'Kab. Garut',
      honestyConfirmed: true,
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;

    const ev2 = uploadCommunityEvidence({
      reportId: r2.report.id,
      submitterUserId: 'usr_b',
      filename: 'jalan-garut.png',
      mimeType: 'image/png',
      buffer: PNG_MAGIC,
    });
    expect(ev2.ok).toBe(true);
    if (ev2.ok) {
      expect(ev2.evidence.isDuplicateImage).toBe(true);
    }

    // 4. Correctly sourced report passes cleanly
    const sourced = runAutomatedSafetyPipeline({
      title: 'Pembaruan Posko Pengungsian Sikka',
      description: 'Posko utama di halaman kantor kecamatan telah menampung 45 keluarga dengan pasokan air bersih.',
      optionalReferenceUrl: 'https://data.bnpb.go.id/posko-sikka',
      evidenceCount: 1,
    });
    expect(sourced.checks.find((c) => c.checkName === 'MISINFORMATION_CHECK')?.result).toBe('PASS');

    // 5. Report with incomplete evidence is labeled INSUFFICIENT_EVIDENCE (NOT CONFIRMED_FALSE!)
    const incomplete = runAutomatedSafetyPipeline({
      title: 'Genangan Air di Jalan Raya Timur',
      description: 'Terdapat genangan air sekitar lutut orang dewasa di depan pasar kecamatan pagi ini.',
    });
    const misCheck = incomplete.checks.find((c) => c.checkName === 'MISINFORMATION_CHECK');
    expect(misCheck?.result).toBe('INSUFFICIENT_EVIDENCE');
    expect(misCheck?.result).not.toBe('CONFIRMED_FALSE');
  });

  it('Privacy tests: detects & redacts phone number, exact residential address, license plate, victim/children image indicators', () => {
    // 1. Personal phone number
    const phone = runAutomatedSafetyPipeline({
      title: 'Warga Membutuhkan Evakuasi',
      description: 'Hubungi nomor pribadi +6281234567890 untuk informasi lokasi keluarga kami.',
    });
    expect(phone.privacyRedactionRequired).toBe(true);
    expect(phone.redactedDescription).toContain('[NOMOR_TELEPON_DISENSOR]');

    // 2. Exact residential address
    const address = runAutomatedSafetyPipeline({
      title: 'Rumah Terdampak Longsor',
      description: 'Kerusakan terjadi pada Jl. Mawar Indah No. 14 RT 03 RW 05 kelurahan selatan.',
    });
    expect(address.privacyRedactionRequired).toBe(true);
    expect(address.redactedDescription).toContain('[ALAMAT_PRESISI_DISENSOR]');

    // 3. License plate
    const plate = runAutomatedSafetyPipeline({
      title: 'Kendaraan Terjebak Banjir',
      description: 'Sebuah mobil pelat nomor B 1234 XYZ terjebak di terowongan jalan utama.',
    });
    expect(plate.privacyRedactionRequired).toBe(true);
    expect(plate.redactedDescription).toContain('[PELAT_KENDARAAN_DISENSOR]');

    // 4. Identifiable victim photo / children's photograph indicator
    const childScan = scanEvidenceBufferForSafety({
      filename: 'foto-anak-korban-wajah.png',
      mimeType: 'image/png',
      buffer: PNG_MAGIC,
    });
    expect(childScan.validFile).toBe(true);
    expect(childScan.privacyRedactionRequired).toBe(true);

    const victimText = runAutomatedSafetyPipeline({
      title: 'Kondisi Pengungsian',
      description: 'Terlampir foto wajah korban di posko pengungsian sementara.',
    });
    expect(victimText.privacyRedactionRequired).toBe(true);
  });
});
