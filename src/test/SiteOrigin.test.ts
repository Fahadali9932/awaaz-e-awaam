import { describe, expect, it } from 'vitest';
import { PRIMARY_SITE_ORIGIN } from '../services/siteOrigin';

describe('primary production site origin', () => {
  it('uses the approved Cloudflare Pages address', () => {
    expect(PRIMARY_SITE_ORIGIN).toBe('https://awaaz-e-awam.pages.dev');
  });
});
