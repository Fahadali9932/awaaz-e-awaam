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

// Shared public metadata for static hosting and client-side navigation.
export const PUBLIC_PAGE_DESCRIPTIONS: Record<string, string> = {
  "/": "Awaaz-e-Awam (آوازِ عوام, Awaz e Awam) is a Greenwich University academic civic complaint platform for Karachi. Report municipal issues in Roman Urdu and track complaint progress.",
  "/about": "Learn about Awaaz-e-Awam, the Greenwich University academic project for AI-assisted civic complaint routing in Karachi.",
  "/contact": "Contact the Awaaz-e-Awam project team about the Karachi civic complaint platform.",
  "/faq": "Find answers about submitting and tracking municipal complaints on Awaaz-e-Awam, including Roman Urdu support.",
  "/privacy-policy": "Read how Awaaz-e-Awam handles citizen information, complaint data and browser storage.",
  "/terms-of-use": "Read the terms of use for the Awaaz-e-Awam academic civic complaint platform."
};
export const PRIVATE_PAGE_DESCRIPTION = 'Awaaz-e-Awam — citizen services.';
export function getWebsiteStructuredData(origin: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Awaaz-e-Awam',
    alternateName: ['آوازِ عوام', 'Awaz e Awam'],
    url: origin.replace(/\/+$/, '') + '/',
    description: PUBLIC_PAGE_DESCRIPTIONS['/'],
    inLanguage: ['en', 'ur'],
  };
}
