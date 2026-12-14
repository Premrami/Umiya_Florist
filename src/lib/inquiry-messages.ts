import type { ZodIssue } from 'zod';
import { INQUIRY_EMAIL_ERROR } from './email-validation';

export const INQUIRY_UNAVAILABLE_MESSAGE =
  'Online enquiries are temporarily unavailable. Please contact us on WhatsApp or call +91 96241 34939.';

/** Present schema failures without exposing internal field names or Zod diagnostics. */
export function inquiryValidationMessage(issue: ZodIssue | undefined): string {
  const field = String(issue?.path[0] ?? '');
  const labels: Record<string, string> = {
    name: 'your name',
    message: 'your message',
    occasion: 'the occasion',
    flowers: 'your flower requirements',
    palette: 'the colour palette',
    size: 'the bouquet size',
    wrapping: 'the wrapping',
    gift_message: 'your message for the recipient',
    address: 'the delivery address',
    frequency: 'the delivery frequency',
    custom_schedule: 'your custom delivery dates or schedule',
    event_type: 'the event type',
    venue: 'the venue or location',
    preferred_contact: 'your preferred contact method',
  };
  if (field === 'email') return INQUIRY_EMAIL_ERROR;
  if (field === 'phone')
    return 'Please enter a valid phone number with 10–15 digits and an optional +country code.';
  if (field === 'guests') return 'Please enter a whole number of guests between 1 and 1,00,000.';
  if (field === 'date') return 'Please enter a valid date that is today or in the future.';
  if (field === 'budget')
    return issue?.message === 'Budget is too large'
      ? 'Please enter a smaller budget in whole rupees.'
      : 'Please enter your budget in whole rupees, without decimals.';
  if (labels[field] && issue?.code === 'too_big')
    return `Please keep ${labels[field]} to ${Number(issue.maximum).toLocaleString('en-IN')} characters or fewer.`;
  if (field === 'name') return 'Please enter your name using at least two characters.';
  if (field === 'message') return 'Please enter your message using at least five characters.';
  if (['occasion', 'palette', 'size', 'wrapping', 'frequency', 'preferred_contact'].includes(field))
    return `Please choose ${labels[field]}.`;
  if (labels[field]) return `Please enter ${labels[field]}.`;
  return 'Please check your enquiry details and try again.';
}
