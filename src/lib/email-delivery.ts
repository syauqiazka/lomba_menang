export interface TransactionalEmailPayload {
  to: string;
  subject: string;
  text: string;
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET';
  otpCode: string;
}

export interface SentEmailRecord {
  to: string;
  subject: string;
  text: string;
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET';
  otpCode: string;
  provider: 'resend' | 'memory-test' | 'dev-noop';
  sentAt: string;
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
): Promise<{ delivered: boolean; provider: SentEmailRecord['provider'] }> {
  const isTestEnv = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (apiKey && from && !isTestEnv) {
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
      }),
    });

    if (!response.ok) {
      throw new Error(`Email delivery provider returned status ${response.status}.`);
    }

    return { delivered: true, provider: 'resend' };
  }

  if (isTestEnv) {
    TEST_EMAIL_LOG.push({
      ...payload,
      provider: 'memory-test',
      sentAt: new Date().toISOString(),
    });
    return { delivered: true, provider: 'memory-test' };
  }

  return { delivered: false, provider: 'dev-noop' };
}
