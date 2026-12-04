export interface TransactionalEmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET';
  otpCode: string;
}

export interface SentEmailRecord {
  to: string;
  subject: string;
  text: string;
  html?: string;
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET';
  otpCode: string;
  provider: 'resend' | 'memory-test' | 'dev-noop';
  sentAt: string;
}

export interface SendTransactionalEmailResult {
  delivered: boolean;
  provider: SentEmailRecord['provider'];
  statusCode?: number;
  errorMessage?: string;
}

const TEST_EMAIL_LOG: SentEmailRecord[] = [];

export function getTestEmailsForTests(): SentEmailRecord[] {
  return [...TEST_EMAIL_LOG];
}

export function resetTestEmailsForTests(): void {
  TEST_EMAIL_LOG.length = 0;
}

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export async function sendTransactionalEmail(
  payload: TransactionalEmailPayload
): Promise<SendTransactionalEmailResult> {
  const isTestEnv = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (apiKey && from && !isTestEnv) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [payload.to],
          subject: payload.subject,
          text: payload.text,
          ...(payload.html ? { html: payload.html } : {}),
        }),
      });

      if (!response.ok) {
        let providerDetail = '';
        try {
          const errJson = (await response.json()) as { message?: string; name?: string };
          if (errJson?.message) {
            providerDetail = ` (${errJson.message})`;
          }
        } catch {
          // ignore non-JSON error body
        }

        return {
          delivered: false,
          provider: 'resend',
          statusCode: response.status,
          errorMessage: `Pengiriman email OTP ditolak layanan email (HTTP ${response.status})${providerDetail}.`,
        };
      }

      return { delivered: true, provider: 'resend' };
    } catch {
      return {
        delivered: false,
        provider: 'resend',
        errorMessage: 'Tidak dapat terhubung ke layanan pengirim email. Coba beberapa saat lagi.',
      };
    }
  }

  if (isTestEnv) {
    TEST_EMAIL_LOG.push({
      ...payload,
      provider: 'memory-test',
      sentAt: new Date().toISOString(),
    });
    return { delivered: true, provider: 'memory-test' };
  }

  return {
    delivered: false,
    provider: 'dev-noop',
    errorMessage: 'Layanan pengirim email OTP belum dikonfigurasi pada server.',
  };
}
