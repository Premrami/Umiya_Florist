import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  dispatch: vi.fn(),
  callbacks: [] as Array<() => Promise<void>>,
}));
vi.mock('../src/lib/supabase/server', () => ({
  service: () => ({ rpc: (...args: unknown[]) => ({ abortSignal: () => mocks.rpc(...args) }) }),
}));
vi.mock('../src/lib/inquiry-alerts', () => ({ dispatchInquiryAlerts: mocks.dispatch }));
vi.mock('next/server', () => ({
  after: (callback: () => Promise<void>) => {
    mocks.callbacks.push(callback);
  },
}));
import { POST } from '../src/app/api/public/inquiries/route';
import { GET as cron } from '../src/app/api/cron/inquiry-alerts/route';
const payload = {
  idempotency_key: '66666666-6666-4666-8666-666666666666',
  name: 'Fixture',
  phone: '+12025550123',
  type: 'General',
  message: 'Development inquiry fixture',
  marketing_consent: false,
};
const request = (patch: Record<string, unknown> = {}) =>
  new Request('http://127.0.0.1:3000/api/public/inquiries', {
    method: 'POST',
    headers: {
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, ...patch }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.callbacks.length = 0;
  vi.stubEnv('INQUIRY_RATE_LIMIT_SALT', 'test-salt');
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://127.0.0.1:3000');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
describe('saved inquiries and alert dispatch', () => {
  it('confirms the saved inquiry even when the background provider worker fails', async () => {
    mocks.rpc.mockResolvedValue({ data: payload.idempotency_key, error: null });
    mocks.dispatch.mockRejectedValue(new Error('provider unavailable'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ received: true });
    expect(mocks.callbacks).toHaveLength(1);
    await expect(mocks.callbacks[0]()).resolves.toBeUndefined();
  });
  it('never dispatches alerts for a rejected inquiry', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'Save failed' } });
    expect((await POST(request())).status).toBe(503);
    expect(mocks.callbacks).toHaveLength(0);
  });
  it('never confirms success without a valid saved database ID', async () => {
    for (const data of [null, '', 'not-a-uuid']) {
      mocks.rpc.mockResolvedValue({ data, error: null });
      expect((await POST(request())).status).toBe(503);
    }
    expect(mocks.callbacks).toHaveLength(0);
  });
  it('uses separate Netlify connection buckets and ignores spoofed forwarded-for', async () => {
    vi.stubEnv('NETLIFY', 'true');
    mocks.rpc.mockResolvedValue({ data: payload.idempotency_key, error: null });
    for (const ip of ['192.0.2.1', '192.0.2.2']) {
      const req = request();
      req.headers.set('x-nf-client-connection-ip', ip);
      req.headers.set('x-forwarded-for', '198.51.100.9');
      const result = await POST(req);
      expect(result.headers.get('Server-Timing')).toMatch(/^inquiry_db;dur=/);
    }
    expect(mocks.rpc.mock.calls[0][1].p_rate_key).not.toBe(mocks.rpc.mock.calls[1][1].p_rate_key);
  });
  it('keeps the worker closed without the exact configured bearer token', async () => {
    vi.stubEnv('CRON_SECRET', 's'.repeat(32));
    expect((await cron(new Request('http://localhost/api/cron/inquiry-alerts'))).status).toBe(401);
    expect(mocks.dispatch).not.toHaveBeenCalled();
    mocks.dispatch.mockResolvedValue(2);
    expect(
      (
        await cron(
          new Request('http://localhost/api/cron/inquiry-alerts', {
            headers: { Authorization: 'Bearer ' + 's'.repeat(32) },
          }),
        )
      ).status,
    ).toBe(200);
  });
});

describe('public enquiry error copy preserves response and insertion behaviour', () => {
  it('returns a field-specific 400 without inserting invalid details', async () => {
    const response = await POST(request({ name: '' }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      field: 'name',
      error: 'Please enter your name using at least two characters.',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.callbacks).toHaveLength(0);
  });
  it('uses the approved temporary-unavailability copy while keeping 503 and no insertion', async () => {
    vi.stubEnv('INQUIRY_RATE_LIMIT_SALT', '');
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error:
        'Online enquiries are temporarily unavailable. Please contact us on WhatsApp or call +91 96241 34939.',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.callbacks).toHaveLength(0);
  });
  it('keeps rate-limit and failed-save responses distinct and retains timing headers', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Too many inquiries' } });
    const limited = await POST(request());
    expect(limited.status).toBe(429);
    expect((await limited.json()).error).toBe('Too many enquiries. Please try again later.');
    expect(limited.headers.get('Server-Timing')).toMatch(/^inquiry_db;dur=/);
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Save failed' } });
    const failed = await POST(request());
    expect(failed.status).toBe(503);
    expect((await failed.json()).error).toBe(
      'Your enquiry could not be confirmed. Please retry; your details have been kept.',
    );
    expect(mocks.callbacks).toHaveLength(0);
  });
});
