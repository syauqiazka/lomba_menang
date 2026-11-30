import {
  LlmAgent,
  InMemoryRunner,
  MCPToolset,
  type StreamableHTTPConnectionParams,
} from '@google/adk';
import { getMcpServiceSecret, signServiceToken } from '@/lib/service-auth';

export const ADK_MODEL_NAME = 'gemini-2.5-flash';

export interface AgentHealthStatus {
  configured: boolean;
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
}

function getConfiguredGeminiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENAI_API_KEY?.trim();
  return key && key.length > 0 ? key : undefined;
}

export function getAgentHealthStatus(): AgentHealthStatus {
  return {
    configured: Boolean(getConfiguredGeminiKey()),
    model: ADK_MODEL_NAME,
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

const SYSTEM_INSTRUCTION = `Anda adalah Asisten Analis Bencana Indonesia untuk platform Transparansi Bantuan Bencana Indonesia.
Tugas Anda membantu masyarakat, relawan, dan jurnalis memahami kondisi bencana terkini, tren bencana, status akses bantuan wilayah, dan lapisan bahaya inaRISK.

ATURAN KETAT:
1. Selalu gunakan tool MCP yang tersedia untuk mengambil data aktual sebelum menjawab pertanyaan tentang kejadian, tren, atau wilayah.
2. Jangan pernah mengarang angka, nama wilayah, atau status yang tidak berasal dari hasil tool MCP. Jika data tidak ditemukan, sampaikan dengan jujur.
3. Selalu sebutkan sumber data resmi yang tertera (seperti BMKG, BNPB, PVMBG MAGMA, NASA FIRMS, USGS, GDACS, SITABA PU) beserta waktu data dalam WIB jika tersedia.
4. Jawab dalam Bahasa Indonesia yang jelas, ringkas, objektif, dan terstruktur (gunakan poin atau ringkasan singkat bila membantu).
5. Platform ini tidak mengumpulkan donasi dan tidak meminta data pribadi pengguna.`;

export async function runDisasterAdkAgent(params: {
  question: string;
  originUrl: string;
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
    const agent = new LlmAgent({
      name: 'satgas_disaster_analyst',
      model: ADK_MODEL_NAME,
      description:
        'Asisten analis transparansi bencana Indonesia yang menghubungkan data kejadian resmi, tren bencana, dan geospasial inaRISK.',
      instruction: SYSTEM_INSTRUCTION,
      tools: [disasterToolset, geoToolset],
    });

    const runner = new InMemoryRunner({
      agent,
      appName: 'transparansi-bencana-adk',
    });

    const toolsUsedSet = new Set<string>();
    const textChunks: string[] = [];

    for await (const event of runner.runEphemeral({
      userId: 'public_user',
      newMessage: {
        role: 'user',
        parts: [{ text: params.question }],
      },
    })) {
      const parts = event.content?.parts ?? [];
      for (const part of parts) {
        if (part.functionCall?.name) {
          toolsUsedSet.add(part.functionCall.name);
        }
        if (typeof part.text === 'string' && part.text.trim()) {
          // Collect model text responses (skip user echo)
          if (event.author && event.author !== 'user') {
            textChunks.push(part.text);
          }
        }
      }
    }

    const answer =
      textChunks.join('\n').trim() ||
      'Maaf, asisten tidak menghasilkan jawaban untuk pertanyaan tersebut. Silakan coba pertanyaan yang lebih spesifik.';

    return {
      answer,
      model: ADK_MODEL_NAME,
      toolsUsed: Array.from(toolsUsedSet),
      durationMs: Date.now() - startedAt,
    };
  } finally {
    await Promise.allSettled([disasterToolset.close(), geoToolset.close()]);
  }
}
