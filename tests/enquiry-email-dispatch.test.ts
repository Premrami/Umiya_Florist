import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, service, fetchMock } = vi.hoisted(() => {
  const rpc = vi.fn();
  return { rpc, service: vi.fn(() => ({ rpc })), fetchMock: vi.fn<typeof fetch>() };
});
vi.mock('server-only', () => ({}));
vi.mock('../src/lib/enquiry-email-transport', () => ({ resendHttpsRequest: fetchMock }));
vi.mock('../src/lib/supabase/server', () => ({ service }));
import { dispatchEnquiryEmail } from '../src/lib/enquiry-email-dispatch';

const origin = 'https://www.umiyaflorist.com';
const id = '1234abcd-1234-4123-8123-123456789abc';
const attempt = '2234abcd-1234-4123-8123-123456789abc';
const providerId = '3234abcd-1234-4123-8123-123456789abc';
const env = {
  NODE_ENV: 'production', INQUIRY_ALERT_RUNTIME_CONTEXT: 'production',
  NEXT_PUBLIC_APP_URL: origin, ENQUIRY_EMAIL_ENABLED: 'true',
  ENQUIRY_RESEND_API_KEY: 'fake-test-key',
  ENQUIRY_EMAIL_FROM: 'Umiya Florist <notifications@mail.umiyaflorist.com>',
  ENQUIRY_EMAIL_TO: 'staff@example.test',
};
const claimed = { data: [{ inquiry_id: id, attempt_id: attempt, event_type: 'wedding' }], error: null };

beforeEach(() => {
  rpc.mockReset();
  service.mockClear();
  fetchMock.mockReset();
});

describe('enquiry email dispatcher (mocked database and provider)', () => {
  it('does not touch the database or provider when disabled or outside production', async () => {
    expect(await dispatchEnquiryEmail(id, origin, { ...env, ENQUIRY_EMAIL_ENABLED: 'false' })).toBe(false);
    expect(await dispatchEnquiryEmail(id, origin, { ...env, CONTEXT: 'deploy-preview' })).toBe(false);
    expect(await dispatchEnquiryEmail(id, 'http://localhost:3000', env)).toBe(false);
    expect(service).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('does not send without a durable claim, including duplicate submissions', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await dispatchEnquiryEmail(id, origin, env)).toBe(false);
    expect(rpc).toHaveBeenCalledWith('claim_inquiry_email', { p_inquiry_id: id });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('stops on claim errors or an unexpected enquiry ID', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: new Error('mock') });
    await expect(dispatchEnquiryEmail(id, origin, env)).rejects.toThrow('claim');
    rpc.mockResolvedValueOnce({ data: [{ ...claimed.data[0], inquiry_id: providerId }], error: null });
    await expect(dispatchEnquiryEmail(id, origin, env)).rejects.toThrow('claim');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('records acceptance with the exact claim token, not delivery', async () => {
    rpc.mockResolvedValueOnce(claimed).mockResolvedValueOnce({ data: true, error: null });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: providerId }), { status: 200 }));
    expect(await dispatchEnquiryEmail(id, origin, env)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenNthCalledWith(2, 'record_inquiry_email_result', {
      p_inquiry_id: id, p_attempt_id: attempt, p_status: 'provider_accepted',
      p_provider_id: providerId, p_last_error: null,
    });
  });
  it('records an uncertain provider result without retrying', async () => {
    rpc.mockResolvedValueOnce(claimed).mockResolvedValueOnce({ data: true, error: null });
    fetchMock.mockRejectedValue(new Error('mock timeout'));
    expect(await dispatchEnquiryEmail(id, origin, env)).toBe(true);
    expect(rpc).toHaveBeenNthCalledWith(2, 'record_inquiry_email_result', expect.objectContaining({
      p_status: 'uncertain', p_provider_id: null,
    }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('never resends if acceptance was followed by a failed outcome write', async () => {
    rpc.mockResolvedValueOnce(claimed).mockResolvedValueOnce({ data: false, error: null });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: providerId }), { status: 200 }));
    await expect(dispatchEnquiryEmail(id, origin, env)).rejects.toThrow('outcome');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
