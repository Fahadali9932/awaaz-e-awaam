import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getReleaseSeoPolicy } from '../../services/releaseSeo';
import { PRIMARY_SITE_ORIGIN } from '../../services/siteOrigin';

function setMeta(name: string, content: string) {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.appendChild(meta);
  }
  meta.content = content;
}

export function ReleaseMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const policy = getReleaseSeoPolicy(pathname);
    setMeta('robots', policy.robots);

    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!policy.canonicalPath) {
      canonical?.remove();
      return;
    }

    const link = canonical ?? document.createElement('link');
    link.rel = 'canonical';
    link.href = `${PRIMARY_SITE_ORIGIN}${policy.canonicalPath === '/' ? '' : policy.canonicalPath}`;
    if (!canonical) document.head.appendChild(link);
  }, [pathname]);

  return null;
}
