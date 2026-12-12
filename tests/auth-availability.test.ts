import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({ getUser: vi.fn(), profile: vi.fn(), from: vi.fn() }));
vi.mock('../src/lib/supabase/server', () => ({
  supabase: async () => ({ auth: { getUser: m.getUser }, from: m.from }),
}));
import { authorize, apiError } from '../src/lib/auth';
beforeEach(() => {
  vi.clearAllMocks();
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: m.profile,
  };
  m.from.mockReturnValue(query);
  m.getUser.mockResolvedValue({ data: { user: { id: 'fixture' } }, error: null });
  m.profile.mockResolvedValue({ data: { id: 'fixture', role: 'owner' }, error: null });
});
it('keeps verified user and active-profile permission checks for every protected call', async () => {
  await authorize('crm');
  expect(m.getUser).toHaveBeenCalledTimes(1);
  expect(m.from).toHaveBeenCalledWith('profiles');
  m.profile.mockResolvedValue({ data: { id: 'fixture', role: 'editor' }, error: null });
  await expect(authorize('finance')).rejects.toThrow('FORBIDDEN');
});
it('distinguishes outages from expired credentials without exposing service details', async () => {
  for (const status of [0, 429, 500, 503]) {
    m.getUser.mockResolvedValue({ data: { user: null }, error: { status } });
    await expect(authorize()).rejects.toThrow('AUTH_UNAVAILABLE');
  }
  expect(apiError(new Error('AUTH_UNAVAILABLE')).status).toBe(503);
  m.getUser.mockResolvedValue({ data: { user: null }, error: { status: 401 } });
  await expect(authorize()).rejects.toThrow('UNAUTHORIZED');
  expect(apiError(new Error('UNAUTHORIZED')).status).toBe(401);
});
it('does not mistake a failed profile query for an inactive account', async () => {
  m.profile.mockResolvedValue({ data: null, error: { code: '503' } });
  await expect(authorize()).rejects.toThrow('AUTH_UNAVAILABLE');
  m.profile.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });
  await expect(authorize()).rejects.toThrow('FORBIDDEN');
});
