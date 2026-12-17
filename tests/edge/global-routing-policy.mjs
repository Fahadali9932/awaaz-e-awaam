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

test('valid external GPS has the same classification and assignment as Karachi GPS', async () => {
  const text = 'Hamare ilaqe mein pichle char din se gas bilkul band hai choolhe thande hain.';
  const local = await submit(24.8607, 67.0011, text);
  const external = await submit(31.5204, 74.3587, text);
  assert.equal(local.status, 200);
  assert.equal(external.status, 200);
  assert.equal(local.body.status, 'assigned');
  assert.equal(external.body.status, 'assigned');
  assert.deepEqual(external.body.assigned_department_ids, local.body.assigned_department_ids);
  assert.ok(external.body.assigned_department_ids.includes('ssgc'));
  assert.equal(external.writes.length, 1);
  assert.equal(external.writes[0].p_lat, 31.5204);
  assert.equal(external.writes[0].p_lng, 74.3587);
});
test('invalid GPS still fails before complaint or evidence persistence', async () => {
  const result = await submit(91, 74.3587, 'Gas bilkul band hai.');
  assert.equal(result.status, 400);
  assert.equal(result.body.code, 'INVALID_COORDINATES');
  assert.equal(result.writes.length, 0);
});
