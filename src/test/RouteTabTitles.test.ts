import { describe, expect, it } from 'vitest';
import { getRouteTitle } from '../services/releaseSeo';

describe('Route tab titles', () => {
  it('updates public route titles, including Urdu, without private identifiers', () => {
    expect(getRouteTitle('/')).toBe('Awaaz-e-Awam');
    expect(getRouteTitle('/about')).toBe('About Us — Awaaz-e-Awam');
    expect(getRouteTitle('/contact')).toBe('Contact Us — Awaaz-e-Awam');
    expect(getRouteTitle('/contact', 'ur')).toBe('ہم سے رابطہ — آوازِ عوام');
    expect(getRouteTitle('/track/123456789012345678901234')).toBe('Track Your Complaint — Awaaz-e-Awam');
    expect(getRouteTitle('/privacy')).toBe('Privacy Policy — Awaaz-e-Awam');
    expect(getRouteTitle('/department/head/login')).toBe('Awaaz-e-Awam');
    expect(getRouteTitle('/constructor')).toBe('Awaaz-e-Awam');
  });
});
