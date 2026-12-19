import 'server-only';
import { request as httpsRequest } from 'node:https';

const endpoint = 'https://api.resend.com/emails';
const maxResponseBytes = 64 * 1024;

export const resendHttpsRequest: typeof fetch = async (input, init) => {
  if (
    input !== endpoint ||
    init?.method !== 'POST' ||
    typeof init.body !== 'string'
  ) {
    throw new Error('Invalid Resend transport request');
  }

  const body = init.body;
  const headers: Record<string, string> = {};

  try {
    new Headers(init.headers).forEach((value, name) => {
      headers[name] = value;
    });
  } catch {
    throw Object.assign(new TypeError('Invalid provider header'), {
      code: 'ERR_INVALID_CHAR',
    });
  }

  headers['user-agent'] = 'UmiyaFlorist-Enquiry/1.0';
  headers['content-length'] = String(Buffer.byteLength(body));

  return new Promise<Response>((resolve, reject) => {
    const req = httpsRequest(endpoint, {
      method: 'POST',
      headers,
      signal: init.signal ?? undefined,
      rejectUnauthorized: true,
    }, (res) => {
      const chunks: Buffer[] = [];
      let total = 0;

      res.on('error', reject);
      res.on('aborted', () => {
        reject(new Error('Provider response aborted'));
      });

      res.on('data', (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk)
          ? chunk : Buffer.from(chunk);

        total += buffer.length;

        if (total > maxResponseBytes) {
          reject(Object.assign(new Error('Response too large'), {
            code: 'RESEND_RESPONSE_TOO_LARGE',
          }));
          res.destroy();
          return;
        }

        chunks.push(buffer);
      });

      res.on('end', () => {
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400) {
          reject(Object.assign(new Error('Provider redirect rejected'), {
            code: 'RESEND_REDIRECT',
          }));
          return;
        }

        try {
          const responseBody = status === 204 || status === 205
            ? null : Buffer.concat(chunks).toString('utf8');

          resolve(new Response(responseBody, { status }));
        } catch (error) {
          reject(error);
        }
      });
    });

    req.on('error', reject);
    req.end(body);
  });
};
