import { describe,it,expect } from 'vitest';
import { assessPassword } from '../features/auth/PasswordStrength';
import { describeDevice } from '../../server/citizen-session/device';
describe('Citizen security presentation',()=>{
  it('uses a local password-strength heuristic and identifies common patterns',()=>{
    expect(assessPassword('')).toBe(0);
    expect(assessPassword('Password123!')).toBe(1);
    expect(assessPassword('short')).toBe(1);
    expect(assessPassword('UniqueWord42')).toBe(2);
    expect(assessPassword('Long-Unrelated7-Word')).toBe(3);
  });
  it('derives bounded, coarse browser labels without storing raw user agent data',()=>{
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0 Edg/140.0.0.0')).toBe('Edge · Windows');
    expect(describeDevice('Mozilla/5.0 (iPhone) Version/18.0 Safari/605.1.15')).toBe('Safari · iOS');
    expect(describeDevice(null)).toBe('Unknown device');
    expect(describeDevice('<script>secret stuff</script>')).toBe('Unknown browser · Unknown OS');
  });
});
