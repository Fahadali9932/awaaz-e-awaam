import { describe, expect, it } from 'vitest';
import { getReleaseSeoPolicy, PUBLIC_INDEXABLE_PATHS, PUBLIC_PAGE_DESCRIPTIONS, getWebsiteStructuredData } from '../services/releaseSeo';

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

it('provides distinct descriptions for every indexable route and a truthful homepage identity', () => {
  const descriptions = PUBLIC_INDEXABLE_PATHS.map(path => PUBLIC_PAGE_DESCRIPTIONS[path]);
  expect(descriptions.every(description => typeof description === 'string' && description.length > 30)).toBe(true);
  expect(new Set(descriptions).size).toBe(PUBLIC_INDEXABLE_PATHS.length);
  const schema = getWebsiteStructuredData('https://awaaz-e-awam.pages.dev');
  expect(schema).toMatchObject({'@type':'WebSite', name:'Awaaz-e-Awam', url:'https://awaaz-e-awam.pages.dev/'});
  expect(schema.alternateName).toContain('آوازِ عوام');
  expect(schema.description).toContain('academic');
});
