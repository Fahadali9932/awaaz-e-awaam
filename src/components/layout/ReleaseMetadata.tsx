import { useLayoutEffect, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from 'react-router-dom';
import { getReleaseSeoPolicy, PUBLIC_PAGE_DESCRIPTIONS, PRIVATE_PAGE_DESCRIPTION, getWebsiteStructuredData, getRouteTitle } from '../../services/releaseSeo';
import { PRIMARY_SITE_ORIGIN } from '../../services/siteOrigin';

function setMeta(name: string, content: string, attribute: 'name' | 'property' = 'name') {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute(attribute, name);
    document.head.appendChild(meta);
  }
  meta.content = content;
}

export function ReleaseMetadata() {
  const { pathname } = useLocation();
  const { language } = useLanguage();

  // Run outside the lazy route/error boundary so a failed route cannot leave a stale tab title.
  useLayoutEffect(() => {
    document.title = getRouteTitle(pathname, language);
  }, [pathname, language]);

  useEffect(() => {
    const policy = getReleaseSeoPolicy(pathname);
    setMeta('robots', policy.robots);
    const description = policy.canonicalPath ? PUBLIC_PAGE_DESCRIPTIONS[policy.canonicalPath] : PRIVATE_PAGE_DESCRIPTION;
    setMeta('description', description);
    setMeta('og:description', description, 'property');
    setMeta('twitter:description', description);
    let websiteData = document.getElementById('awaaz-website-schema');
    if (policy.canonicalPath === '/' && window.location.origin === PRIMARY_SITE_ORIGIN) {
      if (!websiteData) {
        websiteData = document.createElement('script');
        websiteData.id = 'awaaz-website-schema';
        websiteData.setAttribute('type', 'application/ld+json');
        document.head.appendChild(websiteData);
      }
      websiteData.textContent = JSON.stringify(getWebsiteStructuredData(PRIMARY_SITE_ORIGIN));
    } else {
      websiteData?.remove();
    }
    if (policy.canonicalPath) {
      setMeta('og:url', PRIMARY_SITE_ORIGIN + policy.canonicalPath, 'property');
    } else {
      document.head.querySelector('meta[property="og:url"]')?.remove();
    }

    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!policy.canonicalPath) {
      canonical?.remove();
      return;
    }

    const link = canonical ?? document.createElement('link');
    link.rel = 'canonical';
    link.href = `${PRIMARY_SITE_ORIGIN}${policy.canonicalPath}`;
    if (!canonical) document.head.appendChild(link);
  }, [pathname]);

  return null;
}
