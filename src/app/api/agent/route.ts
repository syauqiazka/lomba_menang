import { NextResponse } from 'next/server';
import { z } from 'zod';
import { detectPromptInjection } from '@/lib/security';
import { getAgentHealthStatus, runDisasterAdkAgent } from '@/lib/adk-disaster-agent';

export const maxDuration = 60;

const AgentQuerySchema = z.object({
  question: z.string().min(1).max(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(2000),
      })
    )
    .max(8)
    .optional(),
});

function resolveLocalOrigin(request: Request): string {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export async function GET() {
  const health = getAgentHealthStatus();
  return NextResponse.json(health, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_JSON',
          message: 'Format body permintaan harus berupa JSON yang valid.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = AgentQuerySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Field "question" wajib diisi (1–1.500 karakter).',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const injectionCheck = detectPromptInjection(parsed.data.question);
  if (injectionCheck.blocked) {
    return NextResponse.json(
      {
        error: {
          code: 'PROMPT_POLICY_VIOLATION',
          message: injectionCheck.reason ?? 'Pertanyaan ditolak oleh kebijakan keamanan.',
        },
      },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (parsed.data.history) {
    for (const turn of parsed.data.history) {
      if (turn.role === 'user') {
        const histCheck = detectPromptInjection(turn.content);
        if (histCheck.blocked) {
          return NextResponse.json(
            {
              error: {
                code: 'PROMPT_POLICY_VIOLATION',
                message: histCheck.reason ?? 'Riwayat percakapan ditolak oleh kebijakan keamanan.',
              },
            },
            { status: 403, headers: { 'Cache-Control': 'no-store' } }
          );
        }
      }
    }
  }

  const health = getAgentHealthStatus();
  if (!health.configured) {
    return NextResponse.json(
      {
        error: {
          code: 'GEMINI_API_KEY_MISSING',
          message:
            'GEMINI_API_KEY belum diatur di environment server. Tambahkan GEMINI_API_KEY gratis dari Google AI Studio (aistudio.google.com) ke file .env lalu restart server.',
        },
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const result = await runDisasterAdkAgent({
      question: parsed.data.question.trim(),
      originUrl: resolveLocalOrigin(request),
      history: parsed.data.history,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada agen ADK.';
    console.error('[api/agent] ADK execution error:', message);
    return NextResponse.json(
      {
        error: {
          code: 'AGENT_EXECUTION_ERROR',
          message: 'Gagal memproses pertanyaan dengan asisten ADK. Periksa koneksi atau kuota API Gemini.',
        },
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
