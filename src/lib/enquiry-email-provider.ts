import 'server-only';

const origin = 'https://www.umiyaflorist.com';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const labels: Readonly<Record<string, string>> = {
  wedding: 'Wedding', engagement: 'Engagement', birthday: 'Birthday',
  corporate: 'Corporate', religious: 'Religious', decoration: 'Event decoration',
  event: 'Event decoration', bouquet: 'Bouquet', flowers: 'Flowers',
};

type Env = Record<string, string | undefined>;
export type EnquiryEmailResult =
  | { status: 'disabled' | 'not_configured' | 'failed' | 'uncertain'; last_error: string }
  | { status: 'provider_accepted'; provider_id: string; last_error: null };

export function enquiryEmailRuntimeAllowed(env: Env, requestOrigin: string) {
  return env.NODE_ENV === 'production' &&
    env.NETLIFY_DEV !== 'true' &&
    (!env.VERCEL_ENV || env.VERCEL_ENV === 'production') &&
    env.INQUIRY_ALERT_RUNTIME_CONTEXT === 'production' &&
    (!env.CONTEXT || env.CONTEXT === 'production') &&
    env.NEXT_PUBLIC_APP_URL === origin && requestOrigin === origin;
}

export function enquiryEmailContent(inquiryId: string, eventType: unknown) {
  if (!uuid.test(inquiryId)) throw new Error('Invalid enquiry ID');
  const reference = 'ENQ-' + inquiryId.slice(0, 8).toUpperCase();
  const key = typeof eventType === 'string' ? eventType.trim().toLowerCase() : '';
  const label = Object.hasOwn(labels, key) ? labels[key] : 'General enquiry';
  const subject = `Umiya Florist | New enquiry | ${reference}`;
  const url = origin + '/admin/inquiries';
  const text = ['Umiya Florist', 'Flowers for Every Occasion', '',
    'A new enquiry has been received.', `Event type: ${label}`, `Reference: ${reference}`,
    '', `View enquiry securely: ${url}`, 'Sign in to Umiya Studio to view customer details.'].join('\n');
  // Dynamic content is restricted to constant labels and a validated hex reference.
  const html = `<div style="background:#F7F3EF;padding:24px;font-family:Arial,sans-serif;color:#383433"><div style="max-width:540px;margin:auto;background:#EADFD8;padding:24px;border-radius:12px"><h1 style="font-family:Georgia,serif;text-align:center">Umiya Florist</h1><p style="text-align:center;font-size:12px;color:#695247">FLOWERS FOR EVERY OCCASION</p><hr><h2>New customer enquiry</h2><p>A new enquiry has been received through your website.</p><p>Event type: <strong>${label}</strong></p><p>Reference: <strong>${reference}</strong></p><p><a href="${url}" style="display:inline-block;background:#383433;color:#fff;padding:12px 20px;text-decoration:none;border-radius:6px">View enquiry securely</a></p><p style="font-size:12px">Sign in to Umiya Studio to view customer details.</p></div></div>`;
  return { subject, text, html };
}

// Call only after a durable outbox claim for this enquiry. Never automatically retry.
export async function sendEnquiryEmail(
  inquiryId: string, eventType: unknown, env: Env, requestOrigin: string,
  request: typeof fetch = fetch,
): Promise<EnquiryEmailResult> {
  if (env.ENQUIRY_EMAIL_ENABLED !== 'true' || !enquiryEmailRuntimeAllowed(env, requestOrigin)) {
    return { status: 'disabled', last_error: 'Email alerts are disabled or runtime is not approved.' };
  }
  const apiKey = env.ENQUIRY_RESEND_API_KEY?.trim();
  const from = env.ENQUIRY_EMAIL_FROM?.trim();
  const to = env.ENQUIRY_EMAIL_TO?.trim();
  if (!apiKey || from !== 'Umiya Florist <notifications@mail.umiyaflorist.com>' ||
      !to || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to) || !uuid.test(inquiryId)) {
    return { status: 'not_configured', last_error: 'Email alert configuration is incomplete or invalid.' };
  }
  try {
    const response = await request('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json',
        'Idempotency-Key': `enquiry-email-v1/${inquiryId.toLowerCase()}` },
      body: JSON.stringify({ from, to: [to], ...enquiryEmailContent(inquiryId, eventType) }),
    });
    if (!response.ok) {
      return { status: response.status >= 500 || response.status === 408 || response.status === 409 ? 'uncertain' : 'failed',
        last_error: `Resend HTTP ${response.status}. Review provider logs before retrying.` };
    }
    const result: unknown = await response.json();
    const id = result && typeof result === 'object' && 'id' in result ? result.id : undefined;
    if (typeof id !== 'string' || !uuid.test(id)) {
      return { status: 'uncertain', last_error: 'Provider acceptance could not be confirmed.' };
    }
    return { status: 'provider_accepted', provider_id: id, last_error: null };
  } catch {
    return { status: 'uncertain', last_error: 'Provider result unconfirmed. Review provider logs before retrying.' };
  }
}
