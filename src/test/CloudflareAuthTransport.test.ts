// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createBotVerifier } from '../../server/citizen-session/bot';
import { createCitizenUpstream } from '../../server/citizen-session/data';
import { screenNewPassword } from '../../server/citizen-session/password-screen';
import { SupabaseCitizenProvider } from '../../server/citizen-session/provider';
import { SupabaseStaffProvider } from '../../server/staff-session/provider';

const origin = 'https://jvbulmmdwovtgaxojxhn.supabase.co';
const key = 'sb_publishable_test';
const citizenOrigin = 'https://citizen.example.invalid';
const testCases: Array<{
  name: string;
  accept: (fetcher: typeof fetch) => Promise<boolean>;
  success: () => Response;
}> = [
  {
    name: 'Turnstile',
    accept: (fetcher) => createBotVerifier('fixture-secret', 'citizen.example.invalid', fetcher)(
      new Request(citizenOrigin, { headers: { 'X-Awaaz-Bot-Token': 'fixture-proof' } }), 'register',
    ),
    success: () => Response.json({ success: true, hostname: 'citizen.example.invalid', action: 'register' }),
  },
  {
    name: 'citizen signup',
    accept: async (fetcher) => {
      const result = await new SupabaseCitizenProvider(origin, key, fetcher).register(
        'citizen@example.invalid', 'FixturePass1!', 'Test Citizen', '03000000000', 'a'.repeat(43), citizenOrigin,
      );
      return result === 'verification';
    },
    success: () => Response.json({ user: { identities: [{ id: 'fixture' }] } }),
  },
  {
    name: 'citizen data',
    accept: async (fetcher) => (await createCitizenUpstream(key, fetcher)('/rest/v1/profiles', 'fixture-token')).ok,
    success: () => Response.json([]),
  },
  {
    name: 'password safety screening',
    accept: async (fetcher) => await screenNewPassword('password', fetcher) === 'allowed',
    success: () => new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:0'),
  },
  {
    name: 'staff provider',
    accept: async (fetcher) => (await new SupabaseStaffProvider(origin, key, fetcher)
      .request('/rest/v1/profiles', {}, 'fixture-token')).ok,
    success: () => Response.json([]),
  },
];

describe.each(testCases)('$name transport in Cloudflare Pages', ({ accept, success }) => {
  it('accepts a direct response supported by the Workers runtime', async () => {
    const workerd = vi.fn<typeof fetch>(async (_url, init) => {
      if (init?.redirect === 'error') throw new TypeError('Unsupported redirect mode in Workers');
      return success();
    });
    expect(await accept(workerd).catch(() => false)).toBe(true);
    expect(workerd).toHaveBeenCalledTimes(1);
  });

  it('rejects an upstream redirect without following it', async () => {
    const workerd = vi.fn<typeof fetch>(async (_url, init) => {
      if (init?.redirect === 'error') throw new TypeError('Unsupported redirect mode in Workers');
      if (init?.redirect !== 'manual') return success(); // An automatic follow would lose the original status.
      return new Response(null, { status: 307, headers: { Location: 'https://redirect.example.invalid/' } });
    });
    expect(await accept(workerd).catch(() => false)).toBe(false);
    expect(workerd).toHaveBeenCalledTimes(1);
  });
});
