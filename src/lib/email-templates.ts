export type OtpEmailTemplateKind =
  | 'REGISTER_VERIFY'
  | 'ACCOUNT_EMAIL_VERIFY'
  | 'PASSWORD_RESET';

export interface BuildResqmapOtpEmailInput {
  template: OtpEmailTemplateKind;
  otpCode: string;
  recipientName?: string | null;
  expiresMinutes?: number;
}

export interface RenderedEmailContent {
  subject: string;
  text: string;
  html: string;
}

interface TemplateCopySpec {
  subject: string;
  badgeLabel: string;
  heading: string;
  intro: string;
  preheaderAction: string;
  securityNote: string;
}

const TEMPLATE_COPY: Record<OtpEmailTemplateKind, TemplateCopySpec> = {
  REGISTER_VERIFY: {
    subject: '[ResQMap] Kode Verifikasi Pendaftaran Akun',
    badgeLabel: 'Pendaftaran Akun',
    heading: 'Verifikasi Email Anda untuk Membuat Akun',
    intro:
      'Gunakan kode verifikasi satu kali (OTP) berikut untuk mengonfirmasi alamat email dan menyelesaikan pembuatan akun ResQMap Anda.',
    preheaderAction: 'untuk menyelesaikan pendaftaran akun ResQMap',
    securityNote:
      'Jika Anda tidak merasa mendaftarkan akun di ResQMap, abaikan email ini. Akun tidak akan dibuat tanpa memasukkan kode verifikasi di atas.',
  },
  ACCOUNT_EMAIL_VERIFY: {
    subject: '[ResQMap] Kode Verifikasi Email Akun',
    badgeLabel: 'Verifikasi Email',
    heading: 'Konfirmasi Alamat Email Akun Anda',
    intro:
      'Masukkan kode verifikasi satu kali (OTP) di bawah ini pada halaman dasbor akun ResQMap untuk menandai alamat email Anda sebagai terverifikasi.',
    preheaderAction: 'untuk memverifikasi email akun ResQMap Anda',
    securityNote:
      'Jika Anda tidak meminta verifikasi email ini, Anda dapat mengabaikannya dengan aman dan memastikan kata sandi akun tetap terjaga.',
  },
  PASSWORD_RESET: {
    subject: '[ResQMap] Kode Reset Kata Sandi Akun',
    badgeLabel: 'Keamanan Akun',
    heading: 'Atur Ulang Kata Sandi Akun ResQMap',
    intro:
      'Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda. Masukkan kode OTP berikut bersama kata sandi baru Anda pada halaman masuk.',
    preheaderAction: 'untuk mengatur ulang kata sandi ResQMap Anda',
    securityNote:
      'Jangan bagikan kode ini kepada siapa pun, termasuk pihak yang mengaku dari ResQMap. Jika Anda tidak meminta reset kata sandi, abaikan email ini.',
  },
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildResqmapOtpEmail(input: BuildResqmapOtpEmailInput): RenderedEmailContent {
  const spec = TEMPLATE_COPY[input.template];
  const expiresMinutes = input.expiresMinutes ?? 15;
  const cleanName = input.recipientName?.trim() || '';
  const cleanOtp = input.otpCode.trim();
  const safeName = cleanName ? escapeHtml(cleanName) : '';
  const safeOtp = escapeHtml(cleanOtp);
  const greetingText = cleanName ? `Halo ${cleanName},` : 'Halo,';
  const greetingHtml = safeName ? `Halo <strong>${safeName}</strong>,` : 'Halo,';

  const preheader = `Kode OTP Anda adalah ${safeOtp} ${spec.preheaderAction} (berlaku ${expiresMinutes} menit).`;

  const text = [
    greetingText,
    '',
    spec.intro,
    '',
    `Kode OTP: ${cleanOtp}`,
    `Berlaku selama ${expiresMinutes} menit dan hanya dapat digunakan satu kali.`,
    '',
    spec.securityNote,
    '',
    '— Tim ResQMap (Email otomatis, mohon tidak membalas ke alamat ini)',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <title>${escapeHtml(spec.subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f6f8;color:#08131b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      ${preheader}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6f8;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#faf9f6;border:1px solid #d7e2e8;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:#0f3548;padding:24px 28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block;font-size:19px;font-weight:700;letter-spacing:-0.02em;color:#faf9f6;">ResQMap</span>
                      <span style="display:block;margin-top:3px;font-size:12px;color:#b8cdd9;">Platform Transparansi Kebencanaan &amp; Bantuan Nusantara</span>
                    </td>
                    <td align="right" style="vertical-align:middle;">
                      <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:#164a63;border:1px solid #2b6782;font-size:11px;font-weight:600;color:#faf9f6;white-space:nowrap;">${escapeHtml(spec.badgeLabel)}</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 28px 24px 28px;">
                <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;font-weight:700;color:#0f3548;">
                  ${escapeHtml(spec.heading)}
                </h1>
                <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#273b47;">
                  ${greetingHtml}
                </p>
                <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#3d5360;">
                  ${escapeHtml(spec.intro)}
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
                  <tr>
                    <td align="center" style="background-color:#f0f6f8;border:1px solid #c6d9e2;border-radius:12px;padding:22px 16px;">
                      <span style="display:block;font-size:11px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#4a6777;margin-bottom:10px;">
                        Kode Verifikasi 6 Digit
                      </span>
                      <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Liberation Mono','Courier New',monospace;font-size:32px;line-height:1.15;font-weight:700;letter-spacing:8px;color:#0f3548;user-select:all;-webkit-user-select:all;">
                        ${safeOtp}
                      </div>
                      <span style="display:block;margin-top:10px;font-size:12px;color:#526c7a;">
                        Berlaku selama ${expiresMinutes} menit &middot; Hanya dapat digunakan satu kali
                      </span>
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="background-color:#f4f1ea;border-left:3px solid #d49617;border-radius:6px;padding:12px 14px;font-size:12px;line-height:1.6;color:#4a4332;">
                      <strong>Peringatan Keamanan:</strong> ${escapeHtml(spec.securityNote)}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px 22px 28px;border-top:1px solid #e2eaee;background-color:#f6f8fa;">
                <p style="margin:0;font-size:11px;line-height:1.6;color:#667e8b;">
                  Email ini dikirim secara otomatis oleh sistem autentikasi ResQMap. Mohon jangan membalas email ini atau membagikan kode OTP Anda kepada siapa pun.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject: spec.subject,
    text,
    html,
  };
}
