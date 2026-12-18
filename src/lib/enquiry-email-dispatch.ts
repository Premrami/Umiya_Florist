import 'server-only';
import { service } from './supabase/server';
import { enquiryEmailRuntimeAllowed, sendEnquiryEmail } from './enquiry-email-provider';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Env = Record<string, string | undefined>;

// Only called for the confirmed enquiry ID, never from a batch or historical scan.
export async function dispatchEnquiryEmail(
  inquiryId: string,
  requestOrigin: string,
  env: Env = process.env,
) {
  if (
    env.ENQUIRY_EMAIL_ENABLED !== 'true' ||
    !enquiryEmailRuntimeAllowed(env, requestOrigin) ||
    !uuid.test(inquiryId)
  ) return false;

  const db = service();
  const { data, error } = await db.rpc('claim_inquiry_email', { p_inquiry_id: inquiryId });
  if (error || !Array.isArray(data)) throw new Error('Email queue claim could not be confirmed');
  if (data.length === 0) return false;
  const job = data[0];
  if (data.length !== 1 || !job || job.inquiry_id !== inquiryId ||
    typeof job.attempt_id !== 'string' || !uuid.test(job.attempt_id)) {
    throw new Error('Invalid email queue claim');
  }

  const result = await sendEnquiryEmail(inquiryId, job.event_type, env, requestOrigin);
  const { data: recorded, error: saveError } = await db.rpc('record_inquiry_email_result', {
    p_inquiry_id: inquiryId,
    p_attempt_id: job.attempt_id,
    p_status: result.status,
    p_provider_id: 'provider_id' in result ? result.provider_id : null,
    p_last_error: result.last_error,
  });
  if (saveError || recorded !== true) {
    // Never send again on a failed or ambiguous result write.
    throw new Error('Email outcome could not be recorded; review provider logs');
  }
  return true;
}
