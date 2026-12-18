import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { enquiryEmailContent, sendEnquiryEmail } from '../src/lib/enquiry-email-provider';

const origin = 'https://www.umiyaflorist.com';
const id = '1234abcd-1234-4123-8123-123456789abc';
const env = {
  NODE_ENV: 'production', INQUIRY_ALERT_RUNTIME_CONTEXT: 'production',
  NEXT_PUBLIC_APP_URL: origin, ENQUIRY_EMAIL_ENABLED: 'true',
  ENQUIRY_RESEND_API_KEY: 'fake-test-key',
  ENQUIRY_EMAIL_FROM: 'Umiya Florist <notifications@mail.umiyaflorist.com>',
  ENQUIRY_EMAIL_TO: 'staff@example.test',
};

describe('enquiry email provider (mocked only)', () => {
  it('allows only controlled event labels, never raw input', () => {
    expect(enquiryEmailContent(id, 'wedding').text).toContain('Wedding');
    const content = JSON.stringify(enquiryEmailContent(id, '<script>customer@example.test</script>'));
    expect(content).not.toContain('customer@example.test');
    expect(content).toContain('General enquiry');
    expect(content).toContain('ENQ-1234ABCD');
    expect(enquiryEmailContent(id, '__proto__').text).toContain('General enquiry');
  });
  it('does not send when disabled, in previews, or on a noncanonical origin', async () => {
    const request = vi.fn<typeof fetch>();
    for (const config of [{ ...env, ENQUIRY_EMAIL_ENABLED: 'false' }, { ...env, CONTEXT: 'deploy-preview' },
      { ...env, INQUIRY_ALERT_RUNTIME_CONTEXT: '' }, { ...env, NODE_ENV: 'development' }]) {
      expect((await sendEnquiryEmail(id, 'wedding', config, origin, request)).status).toBe('disabled');
    }
    expect((await sendEnquiryEmail(id, 'wedding', env, 'http://localhost:3000', request)).status).toBe('disabled');
    expect(request).not.toHaveBeenCalled();
  });
  it('requires dedicated credentials and a single staff recipient', async () => {
    const request = vi.fn<typeof fetch>();
    for (const config of [{ ...env, ENQUIRY_RESEND_API_KEY: '' }, { ...env, ENQUIRY_EMAIL_TO: 'a@example.test,b@example.test' }]) {
      expect((await sendEnquiryEmail(id, 'wedding', config, origin, request)).status).toBe('not_configured');
    }
    expect(request).not.toHaveBeenCalled();
  });
  it('sends only to the configured recipient and records acceptance, not delivery', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ id }), { status: 200 }));
    expect(await sendEnquiryEmail(id, 'wedding', env, origin, request)).toEqual({ status: 'provider_accepted', provider_id: id, last_error: null });
    const [url, init] = request.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe(`enquiry-email-v1/${id}`);
    expect(JSON.parse(String(init?.body)).to).toEqual(['staff@example.test']);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('reports rate limits and ambiguous outcomes without retrying', async () => {
    const request = vi.fn<typeof fetch>();
    request.mockResolvedValueOnce(new Response('{}', { status: 429 }));
    expect((await sendEnquiryEmail(id, 'wedding', env, origin, request)).status).toBe('failed');
    request.mockResolvedValueOnce(new Response('{}', { status: 503 }));
    expect((await sendEnquiryEmail(id, 'wedding', env, origin, request)).status).toBe('uncertain');
    request.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    expect((await sendEnquiryEmail(id, 'wedding', env, origin, request)).status).toBe('uncertain');
    request.mockRejectedValueOnce(new Error('timeout'));
    expect((await sendEnquiryEmail(id, 'wedding', env, origin, request)).status).toBe('uncertain');
    expect(request).toHaveBeenCalledTimes(4);
  });
});
