import { describe, it, expect } from 'vitest';
import { isRateLimited, reserveLocalAttempt, rateLimitMessage } from '../features/citizen/security';

describe('Citizen request abuse feedback', () => {
  it('recognizes provider rate-limit responses without confusing invalid credentials', () => {
    expect(isRateLimited({ status: 429 })).toBe(true);
    expect(isRateLimited({ code: 'over_email_send_rate_limit' })).toBe(true);
    expect(isRateLimited({ status: 400, message: 'Invalid login credentials' })).toBe(false);
  });
  it('allows a bounded burst and automatically recovers after the rolling window', () => {
    let attempts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const result = reserveLocalAttempt(attempts, 1000 + i);
      expect(result.allowed).toBe(true);
      attempts = result.attempts;
    }
    const blocked = reserveLocalAttempt(attempts, 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfter).toBe(59);
    const recovered = reserveLocalAttempt(attempts, 62000);
    expect(recovered.allowed).toBe(true);
    expect(recovered.attempts).toEqual([62000]);
  });
  it('reports a concrete retry interval in both languages', () => {
    expect(rateLimitMessage(false, 12)).toContain('12 seconds');
    expect(rateLimitMessage(true, 12)).toContain('12');
  });
});
