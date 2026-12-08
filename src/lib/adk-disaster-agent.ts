import {
  LlmAgent,
  InMemoryRunner,
  MCPToolset,
  type StreamableHTTPConnectionParams,
} from '@google/adk';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {
  getMcpServiceSecret,
  isMcpSecretExplicitlyConfigured,
  signServiceToken,
} from '@/lib/service-auth';

export const DEFAULT_ADK_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_ADK_MODELS = ['gemini-3.1-flash-lite'] as const;

export function getConfiguredAdkModel(): string {
  const raw = process.env.GEMINI_MODEL?.trim();
  return raw && raw.length > 0 ? raw : DEFAULT_ADK_MODEL;
}

export const ADK_MODEL_NAME = getConfiguredAdkModel();

export interface AgentHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AgentHealthStatus {
  configured: boolean;
  mcpSecretConfigured: boolean;
  model: string;
  mcpServers: Array<{
    id: string;
    name: string;
    endpoint: string;
    scope: string;
  }>;
  zeroTrustAuth: string;
}

export interface RunAgentResult {
  answer: string;
  model: string;
  toolsUsed: string[];
  durationMs: number;
  mode: 'adk-gemini' | 'mcp-direct-fallback';
  fallbackNotice?: string;
}

function getConfiguredGeminiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENAI_API_KEY?.trim();
  return key && key.length > 0 ? key : undefined;
}

export function getAgentHealthStatus(): AgentHealthStatus {
  return {
    configured: Boolean(getConfiguredGeminiKey()),
    mcpSecretConfigured: isMcpSecretExplicitlyConfigured(),
    model: getConfiguredAdkModel(),
    mcpServers: [
      {
        id: 'disaster-data',
        name: 'MCP Disaster Data & Trends',
        endpoint: '/api/mcp/disaster-data',
        scope: 'mcp:disaster-data',
      },
      {
        id: 'geo-maps',
        name: 'MCP Geospatial & inaRISK',
        endpoint: '/api/mcp/geo-maps',
        scope: 'mcp:geo-maps',
      },
    ],
    zeroTrustAuth: 'HMAC-SHA256 Bearer Token (short-lived per request)',
  };
}

const SYSTEM_INSTRUCTION = `Anda adalah Asisten Analis Bencana Indonesia untuk platform ResQMap (Transparency of Disaster Needs and Confirmed Assistance).
Tugas Anda membantu masyarakat, relawan, dan jurnalis memahami kondisi bencana terkini, tren bencana, kebutuhan terdampak, bantuan yang terkonfirmasi diterima, serta lapisan bahaya inaRISK.

ATURAN KETAT:
1. Selalu gunakan tool MCP yang tersedia untuk mengambil data aktual sebelum menjawab pertanyaan tentang kejadian, tren, atau wilayah.
2. Jangan pernah mengarang angka, nama wilayah, status VERIFIED, atau data kebutuhan/bantuan yang tidak berasal dari hasil tool MCP. Jika data tidak ditemukan, sampaikan dengan jujur.
3. Selalu sebutkan sumber data resmi yang tertera (seperti BMKG, BNPB, PVMBG MAGMA, NASA FIRMS, USGS, GDACS, SITABA PU) beserta waktu data dalam WIB dan keterbatasan kesegaran data jika ada.
4. Jawab dalam Bahasa Indonesia yang jelas, ringkas, objektif, dan terstruktur (gunakan poin atau ringkasan singkat bila membantu).
5. ResQMap tidak mengumpulkan donasi dan tidak meminta data pribadi pengguna.`;

function buildContextualPrompt(question: string, history?: AgentHistoryTurn[]): string {
  if (!history || history.length === 0) {
    return question;
  }

  const recent = history.slice(-6).map((turn) => {
    const speaker = turn.role === 'user' ? 'Pengguna' : 'Asisten';
    const clipped = turn.content.trim().slice(0, 1200);
    return `${speaker}: ${clipped}`;
  });

  return `Riwayat percakapan sebelumnya:\n${recent.join('\n')}\n\nPertanyaan terbaru pengguna:\n${question}`;
}

/* ---------- Direct Zero-Trust MCP Fallback ---------- */

const KNOWN_REGIONS = [
  'papua selatan',
  'papua tengah',
  'papua pegunungan',
  'papua barat daya',
  'papua barat',
  'papua',
  'nusa tenggara timur',
  'ntt',
  'nusa tenggara barat',
  'ntb',
  'aceh',
  'sumatera utara',
  'sumatera barat',
  'sumatera selatan',
  'riau',
  'kepulauan riau',
  'jambi',
  'bengkulu',
  'lampung',
  'bangka belitung',
  'banten',
  'dki jakarta',
  'jakarta',
  'jawa barat',
  'jawa tengah',
  'di yogyakarta',
  'yogyakarta',
  'jawa timur',
  'bali',
  'kalimantan barat',
  'kalimantan tengah',
  'kalimantan selatan',
  'kalimantan timur',
  'kalimantan utara',
  'sulawesi utara',
  'sulawesi tengah',
  'sulawesi selatan',
  'sulawesi tenggara',
  'gorontalo',
  'sulawesi barat',
  'maluku utara',
  'maluku',
  'sumedang',
  'flores',
  'sikka',
  'bandung',
  'semarang',
  'surabaya',
  'medan',
  'padang',
  'makassar',
];

function extractRegionQuery(lowerQuestion: string): string | null {
  for (const region of KNOWN_REGIONS) {
    if (lowerQuestion.includes(region)) {
      if (region === 'ntt') return 'Nusa Tenggara Timur';
      if (region === 'ntb') return 'Nusa Tenggara Barat';
      return region;
    }
  }
  const match = lowerQuestion.match(/\b(?:wilayah|provinsi|kabupaten|kota|daerah)\s+([a-z][a-z\s]{2,30})/);
  if (match && match[1]) {
    const cleaned = match[1].replace(/\b(yang|atau|dan|ini|terkini|terbaru)\b.*$/i, '').trim();
    const stopWords = new Set(['mana', 'apa', 'mana saja', 'apa saja', 'saja', 'tertinggi', 'terbesar', 'berapa', 'bagaimana']);
    if (cleaned.length >= 3 && !stopWords.has(cleaned)) return cleaned;
  }
  return null;
}

function detectIncidentCategory(lowerQuestion: string): string {
  if (lowerQuestion.includes('gempa') || lowerQuestion.includes('tsunami')) return 'EARTHQUAKE';
  if (lowerQuestion.includes('banjir') || lowerQuestion.includes('genangan')) return 'FLOOD';
  if (lowerQuestion.includes('longsor') || lowerQuestion.includes('jalan putus')) return 'LANDSLIDE';
  if (lowerQuestion.includes('gunung') || lowerQuestion.includes('erupsi') || lowerQuestion.includes('magma')) return 'VOLCANO';
  if (lowerQuestion.includes('cuaca') || lowerQuestion.includes('hujan') || lowerQuestion.includes('angin')) return 'EXTREME_WEATHER';
  if (lowerQuestion.includes('karhutla') || lowerQuestion.includes('titik panas') || lowerQuestion.includes('api') || lowerQuestion.includes('kebakaran')) return 'OTHER';
  return 'ALL';
}

function parseMcpToolJson<T>(res: unknown): T | null {
  if (!res || typeof res !== 'object') return null;
  const content = (res as { content?: Array<{ type?: string; text?: string }> }).content;
  if (!Array.isArray(content)) return null;
  const textItem = content.find((c) => c.type === 'text' && typeof c.text === 'string');
  if (!textItem?.text) return null;
  try {
    return JSON.parse(textItem.text) as T;
  } catch {
    return null;
  }
}

function formatWibShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(dt) + ' WIB';
}

function buildFallbackNotice(reasonCode?: string, reasonMessage?: string): string {
  if (reasonCode === '403') {
    return 'API Gemini mengembalikan 403 (free tier belum aktif pada proyek Google AI Studio ini), sehingga jawaban diambil langsung melalui 2 Zero-Trust MCP Server resmi.';
  }
  if (reasonCode === '429') {
    return 'Kuota permintaan API Gemini sedang penuh (429), sehingga jawaban diambil langsung melalui 2 Zero-Trust MCP Server resmi.';
  }
  const detail = reasonCode ? `kode ${reasonCode}` : reasonMessage ? reasonMessage.slice(0, 80) : 'gangguan layanan LLM';
  return `Model Gemini sedang tidak tersedia (${detail}), sehingga jawaban diambil langsung melalui 2 Zero-Trust MCP Server resmi.`;
}

async function createAuthedMcpClient(url: string, token: string): Promise<Client> {
  const client = new Client({ name: 'satgas-mcp-fallback', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
  await client.connect(transport);
  return client;
}

async function runDirectMcpFallback(params: {
  question: string;
  baseOrigin: string;
  disasterToken: string;
  geoToken: string;
  reasonCode?: string;
  reasonMessage?: string;
}): Promise<{ answer: string; toolsUsed: string[]; fallbackNotice: string }> {
  const lower = params.question.toLowerCase();
  const wantsTrends = /\b(tren|naik|turun|minggu|grafik|perbandingan|provinsi|rapor)\b/.test(lower);
  const wantsInarisk = /\b(inarisk|layer|indeks|peta bahaya)\b/.test(lower);
  const wantsSources = /\b(sumber|instansi|registri|kredibel)\b/.test(lower);
  const wantsAidReconciliation =
    /\b(kebutuhan|bantuan|selisih|rekonsiliasi|diterima|terkonfirmasi|logistik|air bersih|tenda|pangan|surplus)\b/.test(
      lower
    );
  const regionQuery = extractRegionQuery(lower);
  const wantsIncidents =
    /\b(gempa|banjir|longsor|gunung|karhutla|titik panas|cuaca|bencana|kejadian|terkini|terbaru|hari ini)\b/.test(lower) ||
    (!wantsTrends && !wantsInarisk && !wantsSources && !wantsAidReconciliation && !regionQuery);

  const disasterUrl = `${params.baseOrigin}/api/mcp/disaster-data`;
  const geoUrl = `${params.baseOrigin}/api/mcp/geo-maps`;

  const [disasterClient, geoClient] = await Promise.all([
    createAuthedMcpClient(disasterUrl, params.disasterToken),
    createAuthedMcpClient(geoUrl, params.geoToken),
  ]);

  const toolsUsed: string[] = [];
  const sections: string[] = [];

  try {
    if (wantsIncidents) {
      const category = detectIncidentCategory(lower);
      toolsUsed.push('get_disaster_incidents');
      const raw = await disasterClient.callTool({
        name: 'get_disaster_incidents',
        arguments: { category, limit: 6 },
      });
      const parsed = parseMcpToolJson<{
        updatedAt?: string;
        totalMatched?: number;
        incidents?: Array<{
          title: string;
          categoryLabel: string;
          occurredAt: string;
          locationText: string;
          summary: string;
          sourceName?: string;
        }>;
      }>(raw);

      if (parsed?.incidents && parsed.incidents.length > 0) {
        const bullets = parsed.incidents
          .map(
            (inc) =>
              `- **${inc.title}** (${inc.categoryLabel}) — ${inc.locationText}, ${formatWibShort(inc.occurredAt)}. ${inc.summary} _(Sumber: ${inc.sourceName ?? 'Instansi Resmi'})_`
          )
          .join('\n');
        sections.push(
          `### Kejadian Bencana Terkini (${parsed.totalMatched ?? parsed.incidents.length} tercatat)\n${bullets}`
        );
      }
    }

    if (wantsTrends) {
      const category = detectIncidentCategory(lower);
      toolsUsed.push('get_disaster_trends');
      const raw = await disasterClient.callTool({
        name: 'get_disaster_trends',
        arguments: { category, rangeDays: 30 },
      });
      const parsed = parseMcpToolJson<{
        dataUntilLabel?: string;
        categoryLabel?: string;
        unitLabel?: string;
        summary?: {
          last7dCount?: number;
          prev7dCount?: number;
          pctVsPrevWeek?: number | null;
          totalRangeCount?: number;
          avgPerDay?: number;
        };
        topIncreases?: Array<{
          name: string;
          count7d: number;
          prev7d: number;
          diff7d: number;
          pctVsPrevWeek: number | null;
        }>;
        topProvincesBy7d?: Array<{
          name: string;
          count7d: number;
          reportLabel: string;
        }>;
      }>(raw);

      if (parsed?.summary) {
        const pct =
          parsed.summary.pctVsPrevWeek !== null && parsed.summary.pctVsPrevWeek !== undefined
            ? ` (${parsed.summary.pctVsPrevWeek >= 0 ? '+' : ''}${parsed.summary.pctVsPrevWeek}% vs minggu lalu)`
            : '';
        const topList = (parsed.topIncreases ?? [])
          .slice(0, 5)
          .map(
            (p) =>
              `- **${p.name}**: **${p.count7d}** ${parsed.unitLabel ?? 'kejadian'} (naik +${p.diff7d} dari ${p.prev7d}${p.pctVsPrevWeek !== null ? `, +${p.pctVsPrevWeek}%` : ''})`
          )
          .join('\n');
        sections.push(
          `### Tren Bencana (${parsed.categoryLabel ?? 'Semua Bencana'} s.d. ${parsed.dataUntilLabel ?? '-'})\n- **7 hari terakhir:** **${parsed.summary.last7dCount ?? 0}** ${parsed.unitLabel ?? 'kejadian'}${pct}\n- **Total 30 hari:** ${parsed.summary.totalRangeCount ?? 0} (rata-rata ${parsed.summary.avgPerDay ?? 0}/hari)\n${topList ? `\n**Provinsi dengan kenaikan tertinggi:**\n${topList}` : ''}`
        );
      }
    }

    if (regionQuery) {
      toolsUsed.push('search_indonesia_regions');
      const regRaw = await geoClient.callTool({
        name: 'search_indonesia_regions',
        arguments: { query: regionQuery, limit: 4 },
      });
      const regParsed = parseMcpToolJson<{
        regions?: Array<{ code: string; name: string; level: string; status: string }>;
      }>(regRaw);

      if (regParsed?.regions && regParsed.regions.length > 0) {
        const primary = regParsed.regions[0];
        toolsUsed.push('get_region_detail');
        const detailRaw = await disasterClient.callTool({
          name: 'get_region_detail',
          arguments: { regionCode: primary.code },
        });
        const detailParsed = parseMcpToolJson<{
          found?: boolean;
          region?: {
            code: string;
            name: string;
            status?: string;
            stats?: Array<{ label: string; value: string; unit?: string; source?: { title?: string } }>;
            eventImpacts?: Array<{ eventName: string; occurredAt: string; status?: string }>;
          };
        }>(detailRaw);

        const listMd = regParsed.regions
          .map((r) => `- **${r.name}** (Kode \`${r.code}\`) — Status: \`${r.status}\``)
          .join('\n');

        let detailExtra = '';
        if (detailParsed?.found && detailParsed.region?.stats?.length) {
          detailExtra =
            '\n' +
            detailParsed.region.stats
              .slice(0, 4)
              .map(
                (s) =>
                  `- ${s.label}: **${s.value}** ${s.unit ?? ''} _(${s.source?.title ?? 'Sumber Resmi'})_`
              )
              .join('\n');
        }

        sections.push(`### Status Wilayah Terkait ("${regionQuery}")\n${listMd}${detailExtra}`);
      }
    }

    if (wantsInarisk) {
      toolsUsed.push('get_inarisk_hazard_info');
      const raw = await geoClient.callTool({
        name: 'get_inarisk_hazard_info',
        arguments: { hazardType: 'ALL' },
      });
      const parsed = parseMcpToolJson<{
        layers?: Array<{ id: string; name: string; wmsLayer: string; description: string }>;
      }>(raw);

      if (parsed?.layers && parsed.layers.length > 0) {
        const listMd = parsed.layers
          .map((l) => `- **${l.name}** (\`${l.wmsLayer}\`): ${l.description}`)
          .join('\n');
        sections.push(`### Layer Indeks Bahaya inaRISK BNPB ([Buka Peta](/peta))\n${listMd}`);
      }
    }

    if (wantsAidReconciliation) {
      toolsUsed.push('get_aid_reconciliation');
      const raw = await disasterClient.callTool({
        name: 'get_aid_reconciliation',
        arguments: { includeSimulation: false },
      });
      const parsed = parseMcpToolJson<{
        updatedAt?: string;
        reconciliation?: {
          summaryStatus?: string;
          summaryLabel?: string;
          unverifiedNeedCount?: number;
          unverifiedDeliveryCount?: number;
          rows?: Array<{
            itemName: string;
            regionName: string;
            normalizedUnit: string;
            totalVerifiedNeed: number;
            totalConfirmedReceived: number;
            pledgedOrInTransitQuantity: number;
            remainingQuantity: number;
            surplusQuantity: number;
            statusLabel: string;
          }>;
        };
      }>(raw);

      const rec = parsed?.reconciliation;
      if (!rec || rec.summaryStatus === 'INSUFFICIENT_DATA' || !rec.rows || rec.rows.length === 0) {
        sections.push(
          `### Rekonsiliasi Kebutuhan vs Bantuan Terkonfirmasi\n- Status: **Belum cukup data untuk menghitung selisih kebutuhan** (${rec?.summaryLabel ?? 'Belum cukup data'}).\n- Antrean menunggu verifikasi manusia: **${rec?.unverifiedNeedCount ?? 0}** kebutuhan dan **${rec?.unverifiedDeliveryCount ?? 0}** penyaluran (bantuan berstatus \`PLEDGED\`, \`IN_TRANSIT\`, atau \`UNVERIFIED\` tidak dihitung sebagai bantuan diterima).\n- _(Sumber: Database Kebutuhan & Penyaluran Terverifikasi ResQMap | Diperbarui ${parsed?.updatedAt ? formatWibShort(parsed.updatedAt) : '-'})_`
        );
      } else {
        const rowsMd = rec.rows
          .slice(0, 8)
          .map(
            (r) =>
              `- **${r.itemName}** (${r.regionName}): Butuh terverifikasi **${r.totalVerifiedNeed} ${r.normalizedUnit}**, terkonfirmasi diterima **${r.totalConfirmedReceived} ${r.normalizedUnit}**, sisa **${r.remainingQuantity} ${r.normalizedUnit}**${r.surplusQuantity > 0 ? `, surplus **+${r.surplusQuantity} ${r.normalizedUnit}**` : ''} *(janji/jalan: ${r.pledgedOrInTransitQuantity} ${r.normalizedUnit} | ${r.statusLabel})*`
          )
          .join('\n');
        sections.push(
          `### Rekonsiliasi Kebutuhan vs Bantuan Terkonfirmasi (Baca-Saja)\n${rowsMd}\n- _(Hanya catatan berstatus VERIFIED + CONFIRMED_RECEIVED yang mengurangi sisa kebutuhan | Sumber: ResQMap Database | ${parsed?.updatedAt ? formatWibShort(parsed.updatedAt) : '-'})_`
        );
      }
    }

    if (wantsSources) {
      toolsUsed.push('list_official_sources');
      const raw = await disasterClient.callTool({
        name: 'list_official_sources',
        arguments: {},
      });
      const parsed = parseMcpToolJson<{
        totalSources?: number;
        sources?: Array<{ title: string; category: string; url?: string }>;
      }>(raw);

      if (parsed?.sources && parsed.sources.length > 0) {
        const listMd = parsed.sources
          .slice(0, 8)
          .map((s) => `- **${s.title}** (${s.category})${s.url ? ` — [Buka Sumber Resmi](${s.url})` : ''}`)
          .join('\n');
        sections.push(`### Sumber Data Resmi Terverifikasi (${parsed.totalSources ?? parsed.sources.length} registri)\n${listMd}`);
      }
    }

    if (sections.length === 0) {
      toolsUsed.push('get_disaster_incidents');
      const raw = await disasterClient.callTool({
        name: 'get_disaster_incidents',
        arguments: { category: 'ALL', limit: 5 },
      });
      const parsed = parseMcpToolJson<{
        incidents?: Array<{ title: string; locationText: string; occurredAt: string }>;
      }>(raw);
      const fallbackBullets = (parsed?.incidents ?? [])
        .map((inc) => `- **${inc.title}** — ${inc.locationText} (${formatWibShort(inc.occurredAt)})`)
        .join('\n');
      sections.push(
        `### Ringkasan Kejadian Bencana Terkini\n${fallbackBullets || 'Belum ada insiden aktif yang tercatat saat ini.'}`
      );
    }

    sections.push(
      `Lihat visualisasi lengkap di [Peta Nasional](/peta) dan [Analisis Tren](/tren).`
    );

    return {
      answer: sections.join('\n\n'),
      toolsUsed: Array.from(new Set(toolsUsed)),
      fallbackNotice: buildFallbackNotice(params.reasonCode, params.reasonMessage),
    };
  } finally {
    await Promise.allSettled([disasterClient.close(), geoClient.close()]);
  }
}

function isRetryableModelError(errorCode?: string, errorMessage?: string): boolean {
  if (errorCode === '404' || errorCode === '503' || errorCode === '429') {
    return true;
  }
  const msg = (errorMessage ?? '').toLowerCase();
  return (
    msg.includes('404') ||
    msg.includes('not_found') ||
    msg.includes('no longer available') ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded')
  );
}

async function runAdkSingleModel(params: {
  modelName: string;
  promptWithContext: string;
  tools: MCPToolset[];
}): Promise<{
  textChunks: string[];
  toolsUsed: string[];
  errorCode?: string;
  errorMessage?: string;
}> {
  const agent = new LlmAgent({
    name: 'resqmap_disaster_analyst',
    model: params.modelName,
    description:
      'Asisten analis ResQMap yang menghubungkan data kejadian resmi, tren bencana, dan geospasial inaRISK secara read-only.',
    instruction: SYSTEM_INSTRUCTION,
    tools: params.tools,
  });

  const runner = new InMemoryRunner({
    agent,
    appName: 'resqmap-adk',
  });

  const toolsUsedSet = new Set<string>();
  const textChunks: string[] = [];
  let errorCode: string | undefined;
  let errorMessage: string | undefined;

  for await (const event of runner.runEphemeral({
    userId: 'public_user',
    newMessage: {
      role: 'user',
      parts: [{ text: params.promptWithContext }],
    },
  })) {
    if (event.errorCode || event.errorMessage) {
      errorCode = event.errorCode;
      errorMessage = event.errorMessage;
    }
    const parts = event.content?.parts ?? [];
    for (const part of parts) {
      if (part.functionCall?.name) {
        toolsUsedSet.add(part.functionCall.name);
      }
      if (typeof part.text === 'string' && part.text.trim()) {
        if (event.author && event.author !== 'user') {
          textChunks.push(part.text);
        }
      }
    }
  }

  return {
    textChunks,
    toolsUsed: Array.from(toolsUsedSet),
    errorCode,
    errorMessage,
  };
}

export async function runDisasterAdkAgent(params: {
  question: string;
  originUrl: string;
  history?: AgentHistoryTurn[];
}): Promise<RunAgentResult> {
  const apiKey = getConfiguredGeminiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }

  // Ensure Google GenAI SDK sees the key regardless of env var alias
  if (!process.env.GOOGLE_GENAI_API_KEY) {
    process.env.GOOGLE_GENAI_API_KEY = apiKey;
  }
  if (!process.env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = apiKey;
  }

  const startedAt = Date.now();
  const secret = getMcpServiceSecret();

  const disasterToken = signServiceToken(
    { sub: 'adk-disaster-agent', scope: 'mcp:disaster-data', ttlSec: 90 },
    secret
  );
  const geoToken = signServiceToken(
    { sub: 'adk-disaster-agent', scope: 'mcp:geo-maps', ttlSec: 90 },
    secret
  );

  const baseOrigin = params.originUrl.replace(/\/$/, '');

  const disasterParams: StreamableHTTPConnectionParams = {
    type: 'StreamableHTTPConnectionParams',
    url: `${baseOrigin}/api/mcp/disaster-data`,
    header: {
      Authorization: `Bearer ${disasterToken}`,
    },
  };

  const geoParams: StreamableHTTPConnectionParams = {
    type: 'StreamableHTTPConnectionParams',
    url: `${baseOrigin}/api/mcp/geo-maps`,
    header: {
      Authorization: `Bearer ${geoToken}`,
    },
  };

  const disasterToolset = new MCPToolset(disasterParams);
  const geoToolset = new MCPToolset(geoParams);

  try {
    const primaryModel = getConfiguredAdkModel();
    const candidateModels = Array.from(new Set([primaryModel, ...FALLBACK_ADK_MODELS]));
    const promptWithContext = buildContextualPrompt(params.question, params.history);

    let lastTriedModel = primaryModel;
    let lastToolsUsed: string[] = [];
    let adkErrorCode: string | undefined;
    let adkErrorMessage: string | undefined;

    for (let idx = 0; idx < candidateModels.length; idx++) {
      const candidateModel = candidateModels[idx];
      lastTriedModel = candidateModel;

      const attempt = await runAdkSingleModel({
        modelName: candidateModel,
        promptWithContext,
        tools: [disasterToolset, geoToolset],
      });

      if (attempt.textChunks.length > 0) {
        return {
          answer: attempt.textChunks.join('\n').trim(),
          model: candidateModel,
          toolsUsed: attempt.toolsUsed,
          durationMs: Date.now() - startedAt,
          mode: 'adk-gemini',
        };
      }

      lastToolsUsed = attempt.toolsUsed;
      adkErrorCode = attempt.errorCode;
      adkErrorMessage = attempt.errorMessage;

      const hasNextCandidate = idx + 1 < candidateModels.length;
      if (hasNextCandidate && isRetryableModelError(adkErrorCode, adkErrorMessage)) {
        console.warn(
          `[adk-disaster-agent] Model ${candidateModel} returned ${adkErrorCode ?? 'unavailable'}, retrying with ${candidateModels[idx + 1]}.`
        );
        continue;
      }
      break;
    }

    if (adkErrorCode || adkErrorMessage) {
      console.warn(
        `[adk-disaster-agent] Gemini (${lastTriedModel}) returned error (${adkErrorCode ?? 'unknown'}), switching to Zero-Trust MCP fallback.`
      );
      const fallback = await runDirectMcpFallback({
        question: params.question,
        baseOrigin,
        disasterToken,
        geoToken,
        reasonCode: adkErrorCode,
        reasonMessage: adkErrorMessage,
      });

      return {
        answer: fallback.answer,
        model: lastTriedModel,
        toolsUsed: fallback.toolsUsed,
        durationMs: Date.now() - startedAt,
        mode: 'mcp-direct-fallback',
        fallbackNotice: fallback.fallbackNotice,
      };
    }

    return {
      answer:
        'Maaf, asisten tidak menghasilkan jawaban untuk pertanyaan tersebut. Silakan coba pertanyaan yang lebih spesifik.',
      model: lastTriedModel,
      toolsUsed: lastToolsUsed,
      durationMs: Date.now() - startedAt,
      mode: 'adk-gemini',
    };
  } finally {
    await Promise.allSettled([disasterToolset.close(), geoToolset.close()]);
  }
}
