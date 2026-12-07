import { defaultLocalityResolver } from '../../data/karachi/locationResolver';
import { normalizeSearchQuery } from '../../data/karachi/locationSearch';
import type { KarachiDistrict } from '../../types';

export interface ResolvedIncidentArea {
  locality: string;
  district: KarachiDistrict;
  publicLocation: string;
}

/** Use only a recognized, unambiguous locality from the existing municipal directory. */
export function parseIncidentArea(value: unknown): ResolvedIncidentArea | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as { countryCode?: unknown; locality?: unknown };
  if (row.countryCode !== 'PK' || typeof row.locality !== 'string' || !row.locality.trim()) return null;
  const result = defaultLocalityResolver.resolve(row.locality);
  if (result.status !== 'verified' || !result.district || !result.matchedLocality) return null;
  const matched = result.matchedLocality;
  const normalized = normalizeSearchQuery(row.locality);
  if (![matched.name, ...(matched.aliases || [])].some(name => normalizeSearchQuery(name) === normalized)) return null;
  return { locality: matched.name, district: result.district, publicLocation: matched.name };
}

/** Only call in the browser after explicit consent and a fresh device GPS capture. */
export async function resolveCurrentIncidentArea(latitude: number, longitude: number): Promise<ResolvedIncidentArea | null> {
  const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('localityLanguage', 'en');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!response.ok) return null;
    return parseIncidentArea(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
