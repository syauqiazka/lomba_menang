export type UserRole = 'APPLICANT' | 'MODERATOR' | 'ADMIN';

export const ROLE_LABELS_ID: Record<UserRole, string> = {
  APPLICANT: 'Pelapor / Relawan',
  MODERATOR: 'Verifikator',
  ADMIN: 'Administrator',
};
