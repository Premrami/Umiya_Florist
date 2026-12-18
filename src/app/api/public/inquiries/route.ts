import { limitedText } from '@/lib/limited-body';
import { sameOrigin } from '@/lib/origin';
import { z } from 'zod';
import { inquirySchema } from '@/lib/inquiry-validation';
import { inquiryValidationMessage, INQUIRY_UNAVAILABLE_MESSAGE } from '@/lib/inquiry-messages';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';
import { service } from '@/lib/supabase/server';
import { after } from 'next/server';
import { dispatchInquiryAlerts } from '@/lib/inquiry-alerts';
export const maxDuration = 60;
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return Response.json(
      { error: 'We couldn’t verify this request. Please refresh the page and try again.' },
      { status: 403 },
    );
  if (Number(request.headers.get('content-length') ?? 0) > 12000)
    return Response.json(
      { error: 'Your enquiry is too long. Please shorten it and try again.' },
      { status: 413 },
    );
  try {
    const raw = await limitedText(request, 12000);
    if (raw.length > 12000) throw new Error('size');
    const input = inquirySchema.parse(JSON.parse(raw));
    const salt = process.env.INQUIRY_RATE_LIMIT_SALT;
    if (!salt) throw new Error('configuration');
    // Trust only the hosting platform's connection header, never arbitrary forwarded-for.
    const connectionIp =
      process.env.INQUIRY_TRUSTED_PROXY === 'netlify' || process.env.NETLIFY === 'true'
        ? request.headers.get('x-nf-client-connection-ip')
        : process.env.INQUIRY_TRUSTED_PROXY === 'vercel' || process.env.VERCEL
          ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
          : null;
    const ip = connectionIp && isIP(connectionIp) ? connectionIp : 'local';
    const key = createHash('sha256')
      .update(ip + salt)
      .digest('hex');
    const db = service();
    const started = performance.now();
    const { data: inquiryId, error } = await db
      .rpc('submit_inquiry', {
        p_payload: input,
        p_rate_key: key,
      })
      .abortSignal(AbortSignal.timeout(15000));
    const timing = {
      'Server-Timing': `inquiry_db;dur=${(performance.now() - started).toFixed(1)}`,
      'Cache-Control': 'no-store',
    };
    if (error || typeof inquiryId !== 'string' || !z.uuid().safeParse(inquiryId).success)
      return Response.json(
        {
          error: error?.message.includes('Too many')
            ? 'Too many enquiries. Please try again later.'
            : 'Your enquiry could not be confirmed. Please retry; your details have been kept.',
        },
        { status: error?.message.includes('Too many') ? 429 : 503, headers: timing },
      );
    // The database trigger queues alerts atomically with the inquiry. A provider failure never loses it.
    if (typeof inquiryId === 'string')
      after(async () => {
        try {
          await dispatchInquiryAlerts(inquiryId);
        } catch {
          console.error('Inquiry alert dispatch needs attention. Check the admin alert panel.');
        }
        // Keep the existing SMS path independent; email failures cannot change the saved response.
        if (process.env.ENQUIRY_EMAIL_ENABLED === 'true') {
          try {
            const { dispatchEnquiryEmail } = await import('@/lib/enquiry-email-dispatch');
            await dispatchEnquiryEmail(inquiryId, new URL(request.url).origin);
          } catch {
            console.error('Enquiry email dispatch needs attention. Review email queue and provider logs.');
          }
        }
      });
    return Response.json({ received: true }, { status: 201, headers: timing });
  } catch (error) {
    if (error instanceof Error && error.message === 'BODY_TOO_LARGE')
      return Response.json(
        { error: 'Your enquiry is too long. Please shorten it and try again.' },
        { status: 413 },
      );
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      const field = String(issue?.path[0] ?? '');
      return Response.json(
        {
          error: inquiryValidationMessage(issue),
          field,
        },
        { status: 400 },
      );
    }
    if (error instanceof SyntaxError)
      return Response.json(
        { error: 'The enquiry could not be read. Please try again.' },
        { status: 400 },
      );
    return Response.json(
      {
        error:
          error instanceof Error &&
          (error.message === 'configuration' || error.message.includes('configured'))
            ? INQUIRY_UNAVAILABLE_MESSAGE
            : 'Your enquiry could not be confirmed. Your details are kept here. Please retry.',
      },
      { status: 503 },
    );
  }
}
