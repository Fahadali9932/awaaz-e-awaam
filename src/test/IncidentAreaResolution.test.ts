import { describe, expect, it } from 'vitest';
import { parseIncidentArea } from '../lib/geo/resolveIncidentArea';

describe('incident area resolution', () => {
  it('uses the canonical district of a known locality', () => {
    expect(parseIncidentArea({ countryCode: 'PK', locality: 'Clifton' })).toEqual({ locality: 'Clifton', district: 'District South', publicLocation: 'Clifton' });
  });
  it('does not invent a district for an unlisted or incomplete locality', () => {
    expect(parseIncidentArea({ countryCode: 'PK', locality: 'Unknown locality 123' })).toBeNull();
    expect(parseIncidentArea({ countryCode: 'PK', locality: 'Gul' })).toBeNull();
    expect(parseIncidentArea({ countryCode: 'US', locality: 'Clifton' })).toBeNull();
    expect(parseIncidentArea(null)).toBeNull();
  });
});
