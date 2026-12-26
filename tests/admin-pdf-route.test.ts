import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  pdf: vi.fn(),
}));
vi.mock('../src/lib/auth', () => ({
  authorize: mocks.authorize,
  apiError: (e: unknown) =>
    Response.json(
      { error: 'Request failed' },
      { status: e instanceof Error && e.message === 'FORBIDDEN' ? 403 : 400 },
    ),
}));
vi.mock('../src/lib/pdf', () => ({ documentPdf: mocks.pdf }));
import { GET } from '../src/app/api/admin/pdf/route';

const id = '11111111-1111-4111-8111-111111111111';
const customerId = '22222222-2222-4222-8222-222222222222';
const customer = { name: 'Fixture client', billing_address: 'Fixture address' };
const issuer = { name: 'Umiya Florist', address: 'Fixture studio' };
const items = [
  { description: 'Fixture floral decor', quantity: 2, unit_price: 500000, amount: 1000000 },
];
const adjustments = [{ description: 'Fixture discount', amount: -100000 }];
const tax = { subtotal: 900000, tax_bps: 500, tax_amount: 45000, gstin: 'FIXTURE-GSTIN' };
const invoice = {
  id,
  customer_id: customerId,
  number: 42,
  status: 'draft',
  total: 945000,
  snapshot: tax,
};
const balance = { total: 945000, paid: 0, credits: 0, balance: 945000 };
const quotation = {
  id,
  customer_id: customerId,
  number: 43,
  status: 'draft',
  total: 1000000,
  snapshot: { items },
};

function query(data: unknown, error: unknown = null) {
  const result = { data, error };
  const chain = Object.assign(Promise.resolve(result), {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    single: vi.fn().mockResolvedValue(result),
  });
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.order.mockReturnValue(chain);
  return chain;
}

let tables: Record<string, ReturnType<typeof query>>;
let billing: ReturnType<typeof query>;
const request = (kind = 'invoice', recordId = id) =>
  new Request(`http://localhost/api/admin/pdf?kind=${kind}&id=${recordId}`);

beforeEach(() => {
  vi.resetAllMocks();
  tables = {
    invoices: query(invoice),
    quotations: query(quotation),
    public_site_settings: query({ public: issuer }),
    invoice_items: query(items),
    invoice_adjustments: query(adjustments),
    invoice_balances: query(balance),
  };
  billing = query(customer);
  mocks.from.mockImplementation((table: string) => {
    if (!tables[table]) throw new Error('Unexpected table: ' + table);
    return tables[table];
  });
  mocks.rpc.mockImplementation((name: string) => {
    if (name !== 'billing_customers') throw new Error('Unexpected RPC: ' + name);
    return billing;
  });
  mocks.authorize.mockResolvedValue({ db: { from: mocks.from, rpc: mocks.rpc } });
  mocks.pdf.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
});

describe('admin PDF document previews', () => {
  it('includes current billing identity, invoice items, adjustments and tax in a draft', async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="UF-42.pdf"');
    expect(mocks.authorize).toHaveBeenCalledWith('finance');
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('billing_customers');
    expect(billing.select).toHaveBeenCalledWith('name,billing_address');
    expect(billing.eq).toHaveBeenCalledWith('id', customerId);
    expect(tables.invoice_items.eq).toHaveBeenCalledWith('invoice_id', id);
    expect(tables.invoice_adjustments.eq).toHaveBeenCalledWith('invoice_id', id);
    expect(mocks.pdf).toHaveBeenCalledExactlyOnceWith(
      {
        ...invoice,
        ...balance,
        snapshot: { ...tax, customer, issuer: { ...issuer, gstin: tax.gstin }, items, adjustments },
      },
      'Draft invoice',
    );
    expect(invoice.snapshot).toEqual(tax);
    expect(mocks.from).not.toHaveBeenCalledWith('customers');
    expect(mocks.from).not.toHaveBeenCalledWith('payments');
  });

  it('uses the saved itemized quotation and clearly labels the draft', async () => {
    expect((await GET(request('quotation'))).status).toBe(200);
    expect(mocks.pdf).toHaveBeenCalledExactlyOnceWith(
      { ...quotation, snapshot: { items, customer, issuer } },
      'Draft quotation',
    );
    expect(mocks.from.mock.calls.map(([table]) => table)).toEqual([
      'quotations',
      'public_site_settings',
    ]);
  });

  it('preserves finalized snapshots and uses net paid, credits and balance', async () => {
    const historical = {
      ...invoice,
      status: 'finalized',
      snapshot: { ...tax, customer: { name: 'Original name' }, items, adjustments },
    };
    const net = { total: invoice.total, paid: 300000, credits: 45000, balance: 600000 };
    tables.invoices = query(historical);
    tables.invoice_balances = query(net);
    expect((await GET(request())).status).toBe(200);
    expect(mocks.pdf).toHaveBeenCalledExactlyOnceWith({ ...historical, ...net }, 'Invoice');
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.from.mock.calls.map(([table]) => table)).toEqual(['invoices', 'invoice_balances']);
  });

  it.each(['sent', 'accepted', 'rejected'])('preserves %s quotation snapshots', async (status) => {
    const historical = {
      ...quotation,
      status,
      snapshot: { items, customer: { name: 'Original name' } },
    };
    tables.quotations = query(historical);
    expect((await GET(request('quotation'))).status).toBe(200);
    expect(mocks.pdf).toHaveBeenCalledExactlyOnceWith(historical, 'Quotation');
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith('quotations');
  });

  it.each(['public_site_settings', 'invoice_items', 'invoice_adjustments', 'invoice_balances'])(
    'refuses to generate a misleading PDF if %s cannot be read',
    async (table) => {
      tables[table] = query(null, { message: 'Fixture read failure' });
      expect((await GET(request())).status).toBe(400);
      expect(mocks.pdf).not.toHaveBeenCalled();
      expect(mocks.from).not.toHaveBeenCalledWith('payments');
    },
  );

  it('does not generate a draft without billing identity', async () => {
    billing = query(null);
    expect((await GET(request())).status).toBe(400);
    expect(mocks.pdf).not.toHaveBeenCalled();
  });

  it('refuses a draft when the item totals no longer match the invoice', async () => {
    tables.invoice_items = query([]);
    expect((await GET(request())).status).toBe(400);
    expect(mocks.pdf).not.toHaveBeenCalled();
  });

  it('does not render a finalized invoice if the authoritative balance is missing', async () => {
    tables.invoices = query({ ...invoice, status: 'finalized' });
    tables.invoice_balances = query(null);
    expect((await GET(request())).status).toBe(400);
    expect(mocks.pdf).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalledWith('payments');
  });

  it('rejects a stale invoice total and balance mismatch', async () => {
    tables.invoice_balances = query({ ...balance, total: 999999 });
    expect((await GET(request())).status).toBe(400);
    expect(mocks.pdf).not.toHaveBeenCalled();
  });

  it('requires finance authorization before reading anything', async () => {
    mocks.authorize.mockRejectedValue(new Error('FORBIDDEN'));
    expect((await GET(request())).status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.pdf).not.toHaveBeenCalled();
  });

  it('rejects malformed document ids before any billing reads', async () => {
    expect((await GET(request('invoice', 'not-a-uuid'))).status).toBe(400);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.pdf).not.toHaveBeenCalled();
  });
});
