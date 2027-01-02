import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
const { authorize } = vi.hoisted(() => ({ authorize: vi.fn() }));
vi.mock('../src/lib/auth', () => ({
  authorize,
  apiError: (e: unknown) =>
    new Response('{}', {
      status: e instanceof ZodError ? 400 : String(e).includes('UNAUTHORIZED') ? 401 : 403,
    }),
}));
import { GET } from '../src/app/api/admin/lookups/route';
const customer = '11111111-1111-4111-8111-111111111111';
const events = [{ id: 'event', name: 'Birthday', event_date: '2027-02-13' }];
const request = (id = customer) =>
  new Request('https://example.test/api/admin/lookups?kind=invoice_events&id=' + id);
function session(role: string) {
  const limit = vi.fn().mockResolvedValue({ data: events, error: null });
  const order = vi.fn().mockReturnValue({ order: vi.fn().mockReturnValue({ limit }) });
  const eq = vi.fn().mockReturnValue({ order });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  authorize.mockResolvedValue({ db: { from }, profile: { role } });
  return { from, select, eq, order, limit };
}
beforeEach(() => vi.resetAllMocks());
describe('invoice event lookup', () => {
  it.each(['owner', 'admin'])(
    'filters events by client using the %s session and prevents caching',
    async (role) => {
      const db = session(role);
      const result = await GET(request());
      expect(result.status).toBe(200);
      expect(result.headers.get('Cache-Control')).toBe('private, no-store');
      expect(await result.json()).toEqual({ data: events });
      expect(db.from).toHaveBeenCalledWith('events');
      expect(db.select).toHaveBeenCalledWith('id,name,event_date');
      expect(db.eq).toHaveBeenCalledWith('customer_id', customer);
    },
  );
  it.each(['accountant', 'manager', 'editor', 'staff'])(
    'denies %s without querying the database',
    async (role) => {
      const db = session(role);
      expect((await GET(request())).status).toBe(403);
      expect(db.from).not.toHaveBeenCalled();
    },
  );
  it('rejects an invalid client ID', async () => {
    const db = session('owner');
    expect((await GET(request('not-a-uuid'))).status).toBe(400);
    expect(db.from).not.toHaveBeenCalled();
  });
  it('rejects unauthenticated requests', async () => {
    authorize.mockRejectedValue(new Error('UNAUTHORIZED'));
    expect((await GET(request())).status).toBe(401);
  });
});
