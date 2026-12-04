import { z } from 'zod';

export const INQUIRY_EMAIL_ERROR = 'Enter a valid email address, such as name@example.com.';

// Match the browser and API rules, including pasted surrounding whitespace.
export const optionalInquiryEmailSchema = z
  .string()
  .trim()
  .pipe(z.union([z.literal(''), z.string().max(254).pipe(z.email(INQUIRY_EMAIL_ERROR))]))
  .optional();
