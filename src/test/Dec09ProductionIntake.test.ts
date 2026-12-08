import { describe, expect, it } from 'vitest';
import model from '../../supabase/functions/submit-classified-complaint/v11_model.json';
import { assessComplaintDraft, normalizeRomanUrduText, type V11ModelArtifact } from '../../supabase/functions/_shared/v11-engine';

const artifact = model as unknown as V11ModelArtifact;
describe('Production intake — Dec 9 Roman Urdu reports', () => {
  it.each([
    ['light ni arhi', 'kelectric'],
    ['yar yahan hamari gali sari tuti howi ha pichle 2 saal se isko theek karen please', 'kmc'],
    ['bijli ni aa rahi', 'kelectric'],
    ['hamari gali toot hui hai', 'kmc'],
  ])('routes %s without review', (input, dept) => {
    const result = assessComplaintDraft(input, artifact);
    expect(result.state).toBe('ready');
    if (result.state !== 'ready') throw new Error('Expected ready classification: ' + result.state);
    expect(result.prediction.departments).toEqual([dept]);
    expect(result.prediction.needsReview).toBe(false);
  });
  it('normalizes real spelling variants without deleting negation', () => {
    expect(normalizeRomanUrduText('light ni arhi')).toBe('light nahi aa rahi');
    expect(normalizeRomanUrduText('panni ni arha')).toBe('pani nahi aa raha');
  });
  it('does not auto-route a denied road fault as KMC', () => {
    const result = assessComplaintDraft('gali toot hui nahi, gas leak hai', artifact);
    if (result.state === 'invalid') throw new Error('Unexpected invalid complaint');
    expect(result.prediction.departments).not.toContain('kmc');
  });
});
