// Browser-side cooldowns improve UX and reduce accidental repeated requests.
// They are not a security boundary; authoritative quotas remain on the server.
export const DEFAULT_COOLDOWN_MS = 60_000;

export function isRateLimited(cause: unknown): boolean {
  const value = cause as { status?: number; code?: string; message?: string } | null;
  return value?.status === 429 || /rate.limit|too many|over_request_rate_limit|over_email_send_rate_limit/i.test(value?.code || '') || /rate.limit|too many requests|429/i.test(value?.message || '');
}

export function reserveLocalAttempt(attempts: number[], now: number, limit = 10, windowMs = DEFAULT_COOLDOWN_MS): { allowed: boolean; attempts: number[]; retryAfter: number } {
  const recent = attempts.filter(time => time > now - windowMs && time <= now);
  if (recent.length >= limit) return { allowed: false, attempts: recent, retryAfter: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
  return { allowed: true, attempts: [...recent, now], retryAfter: 0 };
}

export function rateLimitMessage(ur: boolean, seconds = 60): string {
  return ur ? `درخواستوں کی حد پوری ہو گئی ہے۔ ${seconds} سیکنڈ بعد دوبارہ کوشش کریں۔` : `Too many requests. Try again in ${seconds} seconds.`;
}
