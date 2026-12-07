import { revalidateTag } from 'next/cache';

/**
 * Safely invalidates a Next.js cache tag during runtime route mutations.
 * Direct route handler calls in Vitest run outside a Next.js static generation store,
 * so any missing-store error is caught without breaking unit/integration tests.
 */
export function safeRevalidateTag(tag: string): void {
  try {
    revalidateTag(tag, 'max');
  } catch {
    // Non-fatal outside Next.js request context
  }
}
