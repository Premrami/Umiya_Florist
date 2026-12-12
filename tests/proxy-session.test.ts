import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ claims: vi.fn(), user: vi.fn(), client: vi.fn() }));
vi.mock('@supabase/ssr', () => ({ createServerClient: m.client }));
import { NextRequest } from 'next/server';
import { proxy, config } from '../src/proxy';
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:3211');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'fixture');
  m.client.mockReturnValue({ auth: { getClaims: m.claims, getUser: m.user } });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it('refreshes page sessions through verified claims without a second getUser call', async () => {
  await proxy(new NextRequest('http://localhost/admin/clients'));
  expect(m.claims).toHaveBeenCalled();
  expect(m.user).not.toHaveBeenCalled();
  expect(config.matcher).not.toContain('/api/admin/:path*');
});
