import { PrismaClient } from '@prisma/client';
import { normalizeAidItemKey, normalizeAidUnit } from '../src/lib/aid-reconciliation';

const prisma = new PrismaClient();

async function main() {
  const floresEvent = await prisma.disasterEvent.findFirst({
    where: { name: { contains: 'Flores', mode: 'insensitive' } },
  });

  if (!floresEvent) {
    console.log('[seed-simulasi] Event Flores NTT tidak ditemukan. Melewati seed.');
    return;
  }

  const existingSimCount = await prisma.aidNeed.count({
    where: { disasterEventId: floresEvent.id, isSimulation: true },
  });

  if (existingSimCount > 0) {
    console.log(
      `[seed-simulasi] Sudah terdapat ${existingSimCount} catatan [SIMULASI] untuk "${floresEvent.name}". Skip (idempoten).`
    );
    return;
  }

  const regionFloresTimur = await prisma.region.findUnique({
    where: { code: '5308' },
    select: { id: true, name: true },
  });
  const regionCode = '5308';
  const regionName = regionFloresTimur?.name ?? 'Kabupaten Flores Timur';

  const now = new Date('2026-08-17T10:00:00.000Z');

  const n1 = await prisma.aidNeed.create({
    data: {
      disasterEventId: floresEvent.id,
      regionId: regionFloresTimur?.id ?? null,
      regionCode,
      regionName,
      category: 'CLEAN_WATER',
      itemName: '[SIMULASI] Air Bersih Tangki & Kemasan',
      normalizedItemKey: normalizeAidItemKey('Air Bersih Tangki Kemasan'),
      quantity: 10000,
      unit: 'liter',
      normalizedUnit: normalizeAidUnit('liter'),
      priority: 'CRITICAL',
      description: '[SIMULASI] Proyeksi kebutuhan air bersih untuk 450 pengungsi posko darurat.',
      sourceName: '[SIMULASI] Posko BPBD Demo ResQMap',
      isSimulation: true,
      reportedByUserId: 'sim_reporter_ntt',
      reportedByName: 'Tim Lapangan [SIMULASI]',
      reportedAt: new Date('2026-08-16T06:00:00.000Z'),
      verificationStatus: 'VERIFIED',
    },
  });

  const n2 = await prisma.aidNeed.create({
    data: {
      disasterEventId: floresEvent.id,
      regionId: regionFloresTimur?.id ?? null,
      regionCode,
      regionName,
      category: 'SHELTER',
      itemName: '[SIMULASI] Tenda Darurat Keluarga',
      normalizedItemKey: normalizeAidItemKey('Tenda Darurat Keluarga'),
      quantity: 150,
      unit: 'unit',
      normalizedUnit: normalizeAidUnit('unit'),
      priority: 'HIGH',
      description: '[SIMULASI] Kebutuhan tenda hunian sementara keluarga terdampak rumah rusak berat.',
      sourceName: '[SIMULASI] Posko BPBD Demo ResQMap',
      isSimulation: true,
      reportedByUserId: 'sim_reporter_ntt',
      reportedByName: 'Tim Lapangan [SIMULASI]',
      reportedAt: new Date('2026-08-16T07:30:00.000Z'),
      verificationStatus: 'VERIFIED',
    },
  });

  const n3 = await prisma.aidNeed.create({
    data: {
      disasterEventId: floresEvent.id,
      regionId: regionFloresTimur?.id ?? null,
      regionCode,
      regionName,
      category: 'FOOD',
      itemName: '[SIMULASI] Paket Pangan Siap Saji',
      normalizedItemKey: normalizeAidItemKey('Paket Pangan Siap Saji'),
      quantity: 600,
      unit: 'paket',
      normalizedUnit: normalizeAidUnit('paket'),
      priority: 'CRITICAL',
      description: '[SIMULASI] Kebutuhan paket makanan keluarga selama masa tanggap darurat.',
      sourceName: '[SIMULASI] Dapur Umum Demo ResQMap',
      isSimulation: true,
      reportedByUserId: 'sim_reporter_ntt',
      reportedByName: 'Tim Lapangan [SIMULASI]',
      reportedAt: new Date('2026-08-16T09:00:00.000Z'),
      verificationStatus: 'VERIFIED',
    },
  });

  const d1 = await prisma.aidDelivery.create({
    data: {
      disasterEventId: floresEvent.id,
      regionId: regionFloresTimur?.id ?? null,
      regionCode,
      regionName,
      category: 'CLEAN_WATER',
      itemName: '[SIMULASI] Air Bersih Tangki & Kemasan',
      normalizedItemKey: normalizeAidItemKey('Air Bersih Tangki Kemasan'),
      quantity: 6500,
      unit: 'liter',
      normalizedUnit: normalizeAidUnit('liter'),
      deliveryStage: 'CONFIRMED_RECEIVED',
      deliveryDate: new Date('2026-08-16T11:00:00.000Z'),
      receivedDate: new Date('2026-08-16T15:30:00.000Z'),
      recipientDescription: '[SIMULASI] Diterima di Posko Induk Larantuka oleh koordinator logistik.',
      providerName: '[SIMULASI] PMI & PDAM Daerah',
      isSimulation: true,
      reportedByUserId: 'sim_reporter_ntt',
      reportedByName: 'Tim Lapangan [SIMULASI]',
      verificationStatus: 'VERIFIED',
    },
  });

  const d2 = await prisma.aidDelivery.create({
    data: {
      disasterEventId: floresEvent.id,
      regionId: regionFloresTimur?.id ?? null,
      regionCode,
      regionName,
      category: 'CLEAN_WATER',
      itemName: '[SIMULASI] Air Bersih Tangki & Kemasan',
      normalizedItemKey: normalizeAidItemKey('Air Bersih Tangki Kemasan'),
      quantity: 3000,
      unit: 'liter',
      normalizedUnit: normalizeAidUnit('liter'),
      deliveryStage: 'PLEDGED',
      deliveryDate: new Date('2026-08-17T08:00:00.000Z'),
      recipientDescription: '[SIMULASI] Komitmen pengiriman tangki tahap dua (belum diterima di posko).',
      providerName: '[SIMULASI] Relawan Provinsi',
      isSimulation: true,
      reportedByUserId: 'sim_reporter_ntt',
      reportedByName: 'Tim Lapangan [SIMULASI]',
      verificationStatus: 'VERIFIED',
    },
  });

  const d3 = await prisma.aidDelivery.create({
    data: {
      disasterEventId: floresEvent.id,
      regionId: regionFloresTimur?.id ?? null,
      regionCode,
      regionName,
      category: 'SHELTER',
      itemName: '[SIMULASI] Tenda Darurat Keluarga',
      normalizedItemKey: normalizeAidItemKey('Tenda Darurat Keluarga'),
      quantity: 90,
      unit: 'unit',
      normalizedUnit: normalizeAidUnit('unit'),
      deliveryStage: 'CONFIRMED_RECEIVED',
      deliveryDate: new Date('2026-08-16T12:00:00.000Z'),
      receivedDate: new Date('2026-08-16T18:00:00.000Z'),
      recipientDescription: '[SIMULASI] Terpasang di zona pengungsian aman Flores Timur.',
      providerName: '[SIMULASI] BNPB Logistik',
      isSimulation: true,
      reportedByUserId: 'sim_reporter_ntt',
      reportedByName: 'Tim Lapangan [SIMULASI]',
      verificationStatus: 'VERIFIED',
    },
  });

  // 1 UNVERIFIED delivery ready for live verifier demonstration on /verifikasi
  await prisma.aidDelivery.create({
    data: {
      disasterEventId: floresEvent.id,
      regionId: regionFloresTimur?.id ?? null,
      regionCode,
      regionName,
      category: 'FOOD',
      itemName: '[SIMULASI] Paket Pangan Siap Saji',
      normalizedItemKey: normalizeAidItemKey('Paket Pangan Siap Saji'),
      quantity: 250,
      unit: 'paket',
      normalizedUnit: normalizeAidUnit('paket'),
      deliveryStage: 'CONFIRMED_RECEIVED',
      deliveryDate: new Date('2026-08-17T07:00:00.000Z'),
      receivedDate: new Date('2026-08-17T09:30:00.000Z'),
      recipientDescription: '[SIMULASI] Menunggu verifikasi petugas di /verifikasi.',
      providerName: '[SIMULASI] Dapur Umum Lapangan',
      isSimulation: true,
      reportedByUserId: 'sim_reporter_ntt',
      reportedByName: 'Tim Lapangan [SIMULASI]',
      verificationStatus: 'UNVERIFIED',
    },
  });

  await prisma.aidVerificationRecord.createMany({
    data: [
      {
        targetType: 'AID_NEED',
        needId: n1.id,
        verifierId: 'sim_verifier_1',
        verifierRole: 'MODERATOR',
        previousStatus: 'UNVERIFIED',
        newStatus: 'VERIFIED',
        notes: '[SIMULASI] Terverifikasi untuk skenario demonstrasi juri ResQMap.',
        verifiedAt: now,
      },
      {
        targetType: 'AID_NEED',
        needId: n2.id,
        verifierId: 'sim_verifier_1',
        verifierRole: 'MODERATOR',
        previousStatus: 'UNVERIFIED',
        newStatus: 'VERIFIED',
        notes: '[SIMULASI] Terverifikasi untuk skenario demonstrasi juri ResQMap.',
        verifiedAt: now,
      },
      {
        targetType: 'AID_NEED',
        needId: n3.id,
        verifierId: 'sim_verifier_1',
        verifierRole: 'MODERATOR',
        previousStatus: 'UNVERIFIED',
        newStatus: 'VERIFIED',
        notes: '[SIMULASI] Terverifikasi untuk skenario demonstrasi juri ResQMap.',
        verifiedAt: now,
      },
      {
        targetType: 'AID_DELIVERY',
        deliveryId: d1.id,
        verifierId: 'sim_verifier_1',
        verifierRole: 'MODERATOR',
        previousStatus: 'UNVERIFIED',
        newStatus: 'VERIFIED',
        notes: '[SIMULASI] Dikonfirmasi diterima melalui skenario demo ResQMap.',
        verifiedAt: now,
      },
      {
        targetType: 'AID_DELIVERY',
        deliveryId: d2.id,
        verifierId: 'sim_verifier_1',
        verifierRole: 'MODERATOR',
        previousStatus: 'UNVERIFIED',
        newStatus: 'VERIFIED',
        notes: '[SIMULASI] Berstatus dijanjikan (tidak mengurangi sisa kebutuhan).',
        verifiedAt: now,
      },
      {
        targetType: 'AID_DELIVERY',
        deliveryId: d3.id,
        verifierId: 'sim_verifier_1',
        verifierRole: 'MODERATOR',
        previousStatus: 'UNVERIFIED',
        newStatus: 'VERIFIED',
        notes: '[SIMULASI] Dikonfirmasi diterima di lapangan.',
        verifiedAt: now,
      },
    ],
  });

  console.log(`[seed-simulasi] Berhasil mengisi 6 catatan terverifikasi + 1 antrean [SIMULASI] untuk "${floresEvent.name}".`);
}

main()
  .catch((err) => {
    console.error('[seed-simulasi] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
