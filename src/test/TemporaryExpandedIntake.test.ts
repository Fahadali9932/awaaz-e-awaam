import { describe, expect, it } from 'vitest';
import { verifyIncidentLocation, verifySindhLocation } from '../lib/geo/sindhEligibility';

describe('Temporary expanded complaint intake', () => {
  it('accepts an actual outside-Sindh GPS pin without altering the legacy eligibility helper', () => {
    const lat = 28.4212;
    const lon = 70.2989;
    expect(verifySindhLocation(lat, lon).code).toBe('OUTSIDE_SINDH');
    expect(verifyIncidentLocation(lat, lon)).toMatchObject({ eligible: true, code: 'ELIGIBLE_EXTERNAL', karachiMetroCovered: false });
  });
  it('retains Karachi service coverage', () => {
    expect(verifyIncidentLocation(24.9056, 67.0822)).toMatchObject({ eligible: true, code: 'ELIGIBLE_SINDH', karachiMetroCovered: true });
  });
  it('rejects missing, out-of-range and swapped coordinates', () => {
    for (const [lat, lon] of [[null, 67], [91, 67], [24, 181], [67, 24], [NaN, 67]]) {
      expect(verifyIncidentLocation(lat, lon).eligible).toBe(false);
    }
  });
});
