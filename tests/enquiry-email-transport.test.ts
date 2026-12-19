import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { httpsMock } = vi.hoisted(() => ({
  httpsMock: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('node:https', () => ({
  request: httpsMock,
}));

import { resendHttpsRequest } from '../src/lib/enquiry-email-transport';

const endpoint = 'https://api.resend.com/emails';
const signal = new AbortController().signal;

const init: RequestInit = {
  method: 'POST',
  headers: {
    Authorization: 'Bearer fake-test-key',
    'Content-Type': 'application/json',
    'Idempotency-Key': 'test-reference',
  },
  body: JSON.stringify({ subject: 'Test only' }),
  signal,
};

function mockResponse(status: number, body: string) {
  const response = Object.assign(new EventEmitter(), {
    statusCode: status,
    destroy: vi.fn(),
  });

  httpsMock.mockImplementation((_url, _options, callback) => {
    return Object.assign(new EventEmitter(), {
      end: vi.fn(() => {
        queueMicrotask(() => {
          callback(response);
          response.emit('data', Buffer.from(body));
          response.emit('end');
        });
      }),
    });
  });

  return response;
}

beforeEach(() => {
  httpsMock.mockReset();
});

describe('Resend native HTTPS transport', () => {
  it('makes one TLS-verified request with the original idempotency key', async () => {
    mockResponse(200, '{"id":"mock-provider-id"}');

    const result = await resendHttpsRequest(endpoint, init);

    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ id: 'mock-provider-id' });
    expect(httpsMock).toHaveBeenCalledTimes(1);
    expect(httpsMock).toHaveBeenCalledWith(
      endpoint,
      expect.objectContaining({
        method: 'POST',
        rejectUnauthorized: true,
        signal,
        headers: expect.objectContaining({
          'idempotency-key': 'test-reference',
          'user-agent': 'UmiyaFlorist-Enquiry/1.0',
        }),
      }),
      expect.any(Function),
    );
  });

  it('preserves provider rejection without retrying', async () => {
    mockResponse(401, '{}');
    const result = await resendHttpsRequest(endpoint, init);

    expect(result.status).toBe(401);
    expect(httpsMock).toHaveBeenCalledTimes(1);
  });

  it('rejects redirects without following them', async () => {
    mockResponse(302, '');

    await expect(resendHttpsRequest(endpoint, init))
      .rejects.toMatchObject({ code: 'RESEND_REDIRECT' });

    expect(httpsMock).toHaveBeenCalledTimes(1);
  });

  it('rejects oversized provider responses', async () => {
    const response = mockResponse(200, 'x'.repeat(65537));

    await expect(resendHttpsRequest(endpoint, init))
      .rejects.toMatchObject({ code: 'RESEND_RESPONSE_TOO_LARGE' });

    expect(response.destroy).toHaveBeenCalled();
  });

  it('reports network failures without retrying', async () => {
    const req = Object.assign(new EventEmitter(), {
      end: vi.fn(() => {
        queueMicrotask(() => {
          req.emit('error', Object.assign(new Error('DNS failure'), {
            code: 'ENOTFOUND',
          }));
        });
      }),
    });

    httpsMock.mockReturnValue(req);

    await expect(resendHttpsRequest(endpoint, init))
      .rejects.toMatchObject({ code: 'ENOTFOUND' });

    expect(httpsMock).toHaveBeenCalledTimes(1);
  });

  it('blocks unapproved destinations', async () => {
    await expect(
      resendHttpsRequest('https://example.com', init),
    ).rejects.toThrow('Invalid Resend transport request');

    expect(httpsMock).not.toHaveBeenCalled();
  });
});
