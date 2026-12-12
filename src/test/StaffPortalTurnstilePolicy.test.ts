// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const hod = readFileSync(new URL('../features/department/auth/HodLoginPage.tsx', import.meta.url), 'utf8');
const officer = readFileSync(new URL('../features/department/auth/OfficerLoginPage.tsx', import.meta.url), 'utf8');

describe('Department staff portal bot-verification policy', () => {
  it.each([['HOD', hod], ['Officer', officer]] as const)('%s login does not load or request a Cloudflare challenge', (_role, source) => {
    expect(source).not.toContain('useCitizenBotChallenge');
    expect(source).not.toContain('verifyBot');
    expect(source).not.toContain('botDialog');
  });
});
