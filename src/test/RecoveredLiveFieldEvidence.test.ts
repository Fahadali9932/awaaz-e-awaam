import { beforeEach, describe, expect, it, vi } from 'vitest';

const gateway = vi.hoisted(() => ({
  rpc: vi.fn(), invoke: vi.fn(), from: vi.fn(), signed: vi.fn(), bucket: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: { rpc: gateway.rpc, functions: { invoke: gateway.invoke },
    from: gateway.from, storage: { from: gateway.bucket } },
}));
vi.mock('../services/syntheticImageDetector', () => ({
  syntheticImageDetector: { screenImage: vi.fn().mockResolvedValue(undefined) },
}));

import { fieldOperations } from '../features/department/services/fieldOperations';

const order = '00000000-0000-4000-8000-000000000001';
const verification = '00000000-0000-4000-8000-000000000002';
const coords = { latitude: 24.9, longitude: 67.1, accuracy: 9 };
const photo = new File(['test-image-fixture'], 'fixture.jpg', { type: 'image/jpeg' });

describe('Live recovered field evidence boundary', () => {
  beforeEach(() => { vi.resetAllMocks(); });
  it('requests the server location decision instead of generating a local token', async () => {
    const timestamp = Date.now();
    const serverRecord = { orderId: order, verificationId: verification, verified: false, distanceMeters: 68, status: 'outside_radius', accuracyMeters: 9 };
    gateway.rpc.mockResolvedValueOnce({ data: serverRecord, error: null });
    expect(await fieldOperations.verifyLocation({ orderId: order, ...coords, deviceTimestamp: timestamp })).toEqual(serverRecord);
    expect(gateway.rpc).toHaveBeenCalledWith('v23_verify_work_location', {
      p_order_id: order, p_lat: coords.latitude, p_lng: coords.longitude, p_accuracy: coords.accuracy,
      p_device_timestamp: new Date(timestamp).toISOString(),
    });
  });
  it('does not manufacture a location decision when the backend rejects verification', async () => {
    gateway.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Assigned active officer required' } });
    await expect(fieldOperations.verifyLocation({ orderId: order, ...coords, deviceTimestamp: Date.now() })).rejects.toThrow('Assigned active officer required');
  });
  it('submits real bytes and the server-issued token through the evidence function', async () => {
    gateway.invoke.mockResolvedValueOnce({ data: { success: true, submitted: true, gpsVerified: false, gpsExceptionReview: true, distanceMeters: 68 }, error: null });
    const result = await fieldOperations.submitWorkCompletion(order, 'ignored-browser-path', { ...coords, verificationId: verification }, photo);
    const [name, options] = gateway.invoke.mock.calls[0];
    expect(name).toBe('upload-department-work-proof');
    expect(options.body.get('orderId')).toBe(order);
    expect(options.body.get('verificationId')).toBe(verification);
    expect(options.body.get('photo')).toBeInstanceOf(Blob);
    expect(options.body.get('latitude')).toBe(String(coords.latitude));
    expect(result).toMatchObject({ success: true, gpsVerified: false, exceptionReview: true });
    expect(gateway.rpc).not.toHaveBeenCalled();
  });
  it('rejects a missing photograph or verification token before any upload', async () => {
    await expect(fieldOperations.submitWorkCompletion(order, 'ignored', coords, photo)).rejects.toThrow('Fresh location verification');
    await expect(fieldOperations.submitWorkCompletion(order, 'ignored', { ...coords, verificationId: verification })).rejects.toThrow('Fresh location verification');
    expect(gateway.invoke).not.toHaveBeenCalled();
  });
  it('requires explicit server confirmation instead of interpreting an empty response as success', async () => {
    gateway.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await expect(fieldOperations.submitWorkCompletion(order, 'ignored', { ...coords, verificationId: verification }, photo)).rejects.toThrow('Submission failed. Try again.');
  });
  it('does not replace missing private evidence with a stock image', async () => {
    const row = { id: 'fixture-proof', order_id: order, storage_path: 'work/kmc/fixture.jpg', decision: 'pending' };
    const query = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: row, error: null }) };
    for (const method of [query.select, query.eq, query.order, query.limit]) method.mockReturnValue(query);
    gateway.from.mockReturnValue(query);
    gateway.bucket.mockReturnValue({ createSignedUrl: gateway.signed });
    gateway.signed.mockResolvedValueOnce({ data: null, error: { message: 'Denied' } });
    await expect(fieldOperations.proofForReview(order)).rejects.toThrow('Work evidence could not be accessed');
    expect(gateway.bucket).toHaveBeenCalledWith('department-work-proof-private');
  });
});
