import { describe, expect, it } from 'vitest';
import { getReleaseSeoPolicy, PUBLIC_INDEXABLE_PATHS } from '../services/releaseSeo';

describe('release SEO policy', () => {
  it('allows indexing only for the selected public information routes', () => {
    expect(PUBLIC_INDEXABLE_PATHS).toEqual([
      '/',
      '/about',
      '/contact',
      '/faq',
      '/privacy-policy',
      '/terms-of-use',
    ]);
    expect(getReleaseSeoPolicy('/').robots).toBe('index,follow');
    expect(getReleaseSeoPolicy('/about').canonicalPath).toBe('/about');
  });

  it('keeps submission, account, dashboard, admin, and department routes out of search', () => {
    for (const path of [
      '/submit',
      '/track/AA-123',
      '/login',
      '/account',
      '/dashboard',
      '/admin/login',
      '/department/head/login',
    ]) {
      expect(getReleaseSeoPolicy(path)).toEqual({
        robots: 'noindex,nofollow,noarchive',
        canonicalPath: null,
      });
    }
  });
});
