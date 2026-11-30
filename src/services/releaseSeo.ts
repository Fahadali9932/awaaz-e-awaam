export const PUBLIC_INDEXABLE_PATHS = [
  '/',
  '/about',
  '/contact',
  '/faq',
  '/privacy-policy',
  '/terms-of-use',
] as const;

const PUBLIC_PATHS = new Set<string>(PUBLIC_INDEXABLE_PATHS);

export type ReleaseSeoPolicy = {
  robots: 'index,follow' | 'noindex,nofollow,noarchive';
  canonicalPath: string | null;
};

export function getReleaseSeoPolicy(pathname: string): ReleaseSeoPolicy {
  const path = pathname === '' ? '/' : pathname.replace(/\/+$/, '') || '/';

  if (PUBLIC_PATHS.has(path)) {
    return { robots: 'index,follow', canonicalPath: path };
  }

  return { robots: 'noindex,nofollow,noarchive', canonicalPath: null };
}
