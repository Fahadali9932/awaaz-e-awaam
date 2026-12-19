// Regression: exercise the actual intake handler without writing production records.
// Run with Node 24+: node --test tests/edge/global-routing-policy.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

let handler;
let writes;
globalThis.Deno = {
  serve(fn) { handler = fn; },
  env: { get(key) { return key === 'SUPABASE_ANON_KEY' ? 'test-anon' : 'test-only'; } },
};
globalThis.makeRoutingTestClient = () => ({
  rpc: async (name, args) => {
    if (name === 'reserve_complaint_intake_quota') return { data: true, error: null };
    assert.equal(name, 'v23_submit_citizen_with_evidence');
    writes.push(args);
    const input = args.p_input;
    const assigned = input.p_needs_review ? [] : input.p_redaction_flags.multi_department_routing.departments;
    return { data: {
      complaint_id: 'test-complaint', reference_number: 'TEST-REF',
      status: input.p_needs_review ? 'under_review' : 'assigned',
      assigned_department_id: assigned[0] ?? null, assigned_department_ids: assigned,
      needs_review: input.p_needs_review, incident_location_saved: true,
    }, error: null };
  },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
});
registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith('jsr:')) return next(specifier, context);
    const source = specifier.includes('supabase-js') ? 'export const createClient = globalThis.makeRoutingTestClient;' : '';
    return { url: 'data:text/javascript,' + encodeURIComponent(source), shortCircuit: true };
  },
});
await import('../../supabase/functions/submit-classified-complaint/index.ts');

async function submit(latitude, longitude, description) {
  writes = [];
  const form = new FormData();
  form.append('payload', JSON.stringify({
    description, incidentDistrict: 'Not identified', incidentLocality: 'Not identified',
    incidentPublicLocation: 'GPS location attached', incidentLatitude: latitude,
    incidentLongitude: longitude, citizenName: 'Fixture', citizenPhone: '03001234567',
    residentialAddress: 'Fixture address',
  }));
  form.append('photo', new Blob([Uint8Array.of(255,216,255,224,0,0,255,217)], { type: 'image/jpeg' }), 'fixture.jpg');
  const res = await handler(new Request('https://local.invalid/submit', { method: 'POST', body: form }));
  return { status: res.status, body: await res.json(), writes: [...writes] };
}

test('valid Sindh GPS routes complaints by issue, not Karachi service coverage', async () => {
  for (const [description, department] of [
    ['Hamare ilaqe mein pichle char din se gas bilkul band hai choolhe thande hain.', 'ssgc'],
    ['humare ghar ke pass wali road bohot zada kharab hoi v hai isko theek kiya jae', 'kmc'],
  ]) {
    const local = await submit(24.8607, 67.0011, description);
    const hyderabad = await submit(25.3960, 68.3578, description);
    assert.equal(local.status, 200);
    assert.equal(hyderabad.status, 200);
    assert.equal(local.body.status, 'assigned');
    assert.equal(hyderabad.body.status, 'assigned');
    assert.deepEqual(hyderabad.body.assigned_department_ids, local.body.assigned_department_ids);
    assert.ok(hyderabad.body.assigned_department_ids.includes(department));
    assert.equal(hyderabad.writes.length, 1);
  }
});
test('outside Sindh fails before complaint or evidence persistence', async () => {
  for (const [lat, lng] of [[31.5204,74.3587],[33.6844,73.0479],[-33.8688,151.2093]]) {
    const result = await submit(lat, lng, 'Gas bilkul band hai.');
    assert.equal(result.status, 422);
    assert.equal(result.body.code, 'OUTSIDE_SINDH');
    assert.equal(result.writes.length, 0);
  }
});
test('invalid GPS still fails before complaint or evidence persistence', async () => {
  const result = await submit(91, 74.3587, 'Gas bilkul band hai.');
  assert.equal(result.status, 400);
  assert.equal(result.body.code, 'INVALID_COORDINATES');
  assert.equal(result.writes.length, 0);
});
