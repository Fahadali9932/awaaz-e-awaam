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

// Shared route titles for initial HTML and client navigation, with no private identifiers.
const ROUTE_TITLES: Record<string, readonly [string, string]> = {
  '/about': ['About Us', 'ہمارا تعارف'],
  '/contact': ['Contact Us', 'ہم سے رابطہ'],
  '/faq': ['FAQs', 'اکثر پوچھے جانے والے سوالات'],
  '/privacy-policy': ['Privacy Policy', 'رازداری کی پالیسی'],
  '/terms-of-use': ['Terms of Use', 'استعمال کے ضوابط'],
  '/submit': ['Write Your Complaint', 'اپنی شکایت درج کریں'],
  '/track': ['Track Your Complaint', 'اپنی شکایت ٹریک کریں'],
  '/dashboard': ['My Complaints', 'میری شکایات'],
  '/account': ['My Account', 'میرا اکاؤنٹ'],
  '/login': ['Sign In', 'لاگ ان'],
  '/register': ['Create Account', 'اکاؤنٹ بنائیں'],
  '/reset-password': ['Reset Password', 'پاس ورڈ تبدیل کریں'],
  '/karachi-map': ['Karachi Public Issue Map', 'کراچی کے عوامی مسائل کا نقشہ'],
  '/offline': ['Offline', 'انٹرنیٹ دستیاب نہیں'],
};
export function getRouteTitle(pathname: string, language: 'en' | 'ur' = 'en'): string {
  const path = pathname.replace(/\\/+$/, '') || '/';
  // Preserve the approved brand-only homepage and staff tab titles.
  if (path === '/' || /^\\/(department|admin)(\\/|$)/i.test(path)) return 'Awaaz-e-Awam';
  const canonical = path === '/privacy' ? '/privacy-policy' : path === '/terms' ? '/terms-of-use' : path === '/write-complaint' ? '/submit' : path.startsWith('/track/') ? '/track' : path;
  const labels = ROUTE_TITLES[canonical];
  if (!Array.isArray(labels)) return 'Awaaz-e-Awam';
  return language === 'ur' ? labels[1] + ' — آوازِ عوام' : labels[0] + ' — Awaaz-e-Awam';
}
