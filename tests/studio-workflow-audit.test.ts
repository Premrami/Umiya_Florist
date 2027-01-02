import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { rupeesToPaise } from '../src/lib/studio-money';
const mocks = vi.hoisted(() => ({
  supabase: vi.fn(),
  service: vi.fn(() => {
    throw new Error('No service credentials in this test');
  }),
  razorpay: vi.fn(() => {
    throw new Error('No external payment provider in this test');
  }),
}));
vi.mock('server-only', () => ({}));
vi.mock('../src/lib/supabase/server', () => ({
  supabase: mocks.supabase,
  service: mocks.service,
}));
vi.mock('../src/lib/razorpay', () => ({ razorpay: mocks.razorpay }));
vi.mock('../src/lib/public-cache', () => ({ invalidatePublicContent: vi.fn() }));
import { POST as action } from '../src/app/api/admin/actions/route';
import { POST as clientWrite, GET as listRecords } from '../src/app/api/admin/[module]/route';
import { GET as lookup } from '../src/app/api/admin/lookups/route';

const userIds = {
  owner: '11111111-1111-4111-8111-111111111111',
  accountant: '22222222-2222-4222-8222-222222222222',
  editor: '33333333-3333-4333-8333-333333333333',
};
let db: PGlite;
let signedIn: string | null = userIds.owner;
const origin = 'https://studio-fixture.example';
type Row = Record<string, unknown>;
async function query(sql: string, args: unknown[] = []) {
  return (await db.query<Row>(sql, args)).rows;
}
async function one(sql: string, args: unknown[] = []) {
  const rows = await query(sql, args);
  expect(rows).toHaveLength(1);
  return rows[0];
}
async function as(role: keyof typeof userIds | 'anon') {
  signedIn = role === 'anon' ? null : userIds[role];
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [signedIn ?? '']);
  await db.exec(role === 'anon' ? 'set role anon' : 'set role authenticated');
}
async function result(fn: () => Promise<unknown>) {
  try {
    return { data: await fn(), error: null };
  } catch (error) {
    return { data: null, error };
  }
}
// Minimal test-only adapter: all SQL runs under the selected user's actual RLS.
// The route handlers and DB procedures are real; Supabase HTTP transport is isolated.
const rpcSql: Record<string, string> = {
  save_quotation: 'select save_quotation($1,$2,$3,$4,$5::jsonb) as value',
  transition_quote: 'select transition_quote($1,$2) as value',
  accept_quote: 'select accept_quote($1,$2,$3) as value',
  create_direct_invoice: 'select create_direct_invoice($1,$2,$3,$4) as value',
  create_invoice_from_quotation: 'select create_invoice_from_quotation($1) as value',
  adjust_invoice: 'select adjust_invoice($1,$2,$3) as value',
  finalize_invoice: 'select finalize_invoice($1) as value',
  manual_payment: 'select manual_payment($1,$2,$3,$4,$5) as value',
};
function sessionAdapter() {
  return {
    auth: {
      getUser: async () => ({ data: { user: signedIn ? { id: signedIn } : null }, error: null }),
    },
    rpc: async (name: string, args: Row) => {
      const sql = rpcSql[name];
      if (!sql) throw new Error('Unexpected RPC: ' + name);
      const params = Object.values(args).map((value) =>
        Array.isArray(value) ? JSON.stringify(value) : value,
      );
      return result(async () => (await one(sql, params)).value ?? null);
    },
    from: (table: string) => {
      if (table === 'profiles') {
        const filters: Row = {};
        const builder = {
          eq(key: string, value: unknown) {
            filters[key] = value;
            return builder;
          },
          single: () =>
            result(() =>
              one('select id,role,display_name from profiles where id=$1 and active=$2', [
                filters.id,
                filters.active,
              ]),
            ),
        };
        return { select: () => builder };
      }
      if (table === 'customers') {
        return {
          insert: (v: Row) => ({
            select: () => ({
              single: () =>
                result(() =>
                  one(
                    'insert into customers(name,phone,customer_type,status)values($1,$2,$3,$4)returning id,name,phone,customer_type,status',
                    [v.name, v.phone, v.customer_type, v.status],
                  ),
                ),
            }),
          }),
        };
      }
      if (table === 'invoices') {
        let id: unknown;
        const builder = {
          eq(key: string, value: unknown) {
            expect(key).toBe('id');
            id = value;
            return builder;
          },
          order: () => builder,
          range: async () => {
            const response = await result(() =>
              id
                ? query('select * from invoices where id=$1', [id])
                : query('select * from invoices'),
            );
            return { ...response, count: Array.isArray(response.data) ? response.data.length : 0 };
          },
        };
        return { select: () => builder };
      }
      if (table === 'invoice_balances') {
        return {
          select: () => ({
            in: (column: string, ids: string[]) => {
              expect(column).toBe('id');
              return result(() =>
                query(
                  'select id,paid,balance,credits from invoice_balances where id=any($1::uuid[])',
                  [ids],
                ),
              );
            },
          }),
        };
      }
      if (table === 'events') {
        let customer: unknown;
        const builder = {
          eq(key: string, value: unknown) {
            expect(key).toBe('customer_id');
            customer = value;
            return builder;
          },
          order() {
            return builder;
          },
          limit: (limit: number) =>
            result(() =>
              query(
                'select id,name,event_date::text from events where customer_id=$1 order by event_date desc,id limit $2',
                [customer, limit],
              ),
            ),
        };
        return {
          select: (columns: string) => {
            expect(columns).toBe('id,name,event_date');
            return builder;
          },
        };
      }
      if (table === 'event_expenses') {
        return {
          insert: (v: Row) =>
            result(() =>
              query(
                'insert into event_expenses(event_id,name,category,amount)values($1,$2,$3,$4)returning id',
                [v.event_id, v.name, v.category, v.amount],
              ),
            ),
        };
      }
      throw new Error('Unexpected table: ' + table);
    },
  };
}
function post(path: string, body: Row, requestOrigin = origin) {
  return new Request(origin + path, {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
function call(body: Row, requestOrigin = origin) {
  return action(post('/api/admin/actions', body, requestOrigin));
}
async function ok(response: Response) {
  const payload = await response.json();
  expect(response.status, JSON.stringify(payload)).toBe(200);
  return payload.data;
}
async function addClient(name: string, phone: string) {
  return ok(
    await clientWrite(
      post('/api/admin/clients', {
        name,
        phone,
        customer_type: 'Event Customer',
        status: 'active',
      }),
      { params: Promise.resolve({ module: 'clients' }) },
    ),
  );
}
function eventsFor(customer: string) {
  return lookup(new Request(origin + '/api/admin/lookups?kind=invoice_events&id=' + customer));
}
beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', origin);
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema auth,public,storage to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;`,
  );
  for (const file of (await readdir('supabase/migrations'))
    .filter((x) => x.endsWith('.sql'))
    .sort()) {
    await db.exec(
      (await readFile('supabase/migrations/' + file, 'utf8')).replace(
        'create extension if not exists pgcrypto;',
        '-- gen_random_uuid is built in to PGlite',
      ),
    );
  }
  await db.exec(
    'grant select,insert,update,delete on all tables in schema public to anon,authenticated,service_role;grant usage,select on all sequences in schema public to anon,authenticated,service_role',
  );
  for (const [role, id] of Object.entries(userIds)) {
    await db.query('insert into auth.users(id)values($1)', [id]);
    await db.query('insert into profiles(id,display_name,role)values($1,$2,$3)', [
      id,
      'Fixture ' + role,
      role,
    ]);
  }
  mocks.supabase.mockImplementation(async () => sessionAdapter());
  await as('owner');
}, 30000);
afterAll(async () => {
  await db?.close();
  vi.unstubAllEnvs();
});
describe.sequential('isolated client-to-payment audit', () => {
  let client: string, other: string, quote: string, event: string, invoice: string;
  const items = [
    {
      description: 'Birthday flowers — fixture',
      quantity: 2,
      unit_price: rupeesToPaise('6000.25'),
    },
    {
      description: 'Stage arrangement — fixture',
      quantity: 1,
      unit_price: rupeesToPaise('3000.50'),
    },
  ];
  const quoteTotal = 1500100;
  const advance = rupeesToPaise('5000.25');
  const paidKey = randomUUID();
  it('creates distinct clients through the API and rejects duplicate numbers', async () => {
    client = (await addClient('Client A — fixture', '+12025550123')).id;
    other = (await addClient('Client B — fixture', '+12025550124')).id;
    expect(client).not.toBe(other);
    const duplicate = await clientWrite(
      post('/api/admin/clients', {
        name: 'Duplicate fixture',
        phone: '+12025550123',
        customer_type: 'Event Customer',
      }),
      { params: Promise.resolve({ module: 'clients' }) },
    );
    expect(duplicate.status).toBe(400);
    expect((await query('select id from customers')).length).toBe(2);
  });
  it('saves actual quote line totals, transitions sent/accepted and books the event only once', async () => {
    quote = await ok(
      await call({
        action: 'save_quote',
        id: '',
        customer_id: client,
        name: 'Birthday fixture',
        valid_until: '2027-12-31',
        items,
      }),
    );
    expect(Number((await one('select total from quotations where id=$1', [quote])).total)).toBe(
      quoteTotal,
    );
    expect(
      (await call({ action: 'booking', id: quote, date: '2027-12-15', venue: 'Fixture venue' }))
        .status,
    ).toBe(400);
    await ok(await call({ action: 'quote_status', id: quote, status: 'sent' }));
    await ok(await call({ action: 'quote_status', id: quote, status: 'accepted' }));
    event = await ok(
      await call({ action: 'booking', id: quote, date: '2027-12-15', venue: 'Fixture venue' }),
    );
    expect(
      await ok(
        await call({ action: 'booking', id: quote, date: '2027-12-15', venue: 'Fixture venue' }),
      ),
    ).toBe(event);
    expect(
      await one('select customer_id,status,agreed_amount from events where id=$1', [event]),
    ).toMatchObject({ customer_id: client, status: 'confirmed', agreed_amount: quoteTotal });
    expect((await query('select id from events')).length).toBe(1);
    expect(
      (
        await call({
          action: 'save_quote',
          id: quote,
          customer_id: client,
          name: 'Unexpected edit',
          valid_until: '2027-12-31',
          items,
        })
      ).status,
    ).toBe(400);
  });
  it('shows only the selected client’s event and rejects an invoice for a mismatched client', async () => {
    expect(await ok(await eventsFor(client))).toEqual([
      { id: event, name: 'Birthday fixture', event_date: '2027-12-15' },
    ]);
    expect(await ok(await eventsFor(other))).toEqual([]);
    expect(
      (
        await call({
          action: 'invoice',
          customer_id: other,
          event_id: event,
          description: 'Wrong client fixture',
          amount: quoteTotal,
        })
      ).status,
    ).toBe(400);
    invoice = await ok(
      await call({
        action: 'invoice',
        customer_id: client,
        event_id: event,
        description: 'Birthday decorations — fixture',
        amount: quoteTotal,
      }),
    );
    expect(
      await one('select customer_id,event_id,status,total from invoices where id=$1', [invoice]),
    ).toMatchObject({ customer_id: client, event_id: event, status: 'draft', total: quoteTotal });
    expect(
      (
        await call({
          action: 'payment',
          id: invoice,
          amount: advance,
          method: 'cash',
          reference: 'Unfinalized fixture',
          key: paidKey,
        })
      ).status,
    ).toBe(400);
  });
  it('applies a decimal discount, tracks event expense, freezes final invoice and preserves totals', async () => {
    await ok(
      await call({
        action: 'expense',
        id: event,
        name: 'Flowers fixture',
        category: 'Fresh flowers',
        amount: rupeesToPaise('4500.50'),
      }),
    );
    await ok(
      await call({
        action: 'adjust',
        id: invoice,
        description: 'Approved fixture discount',
        amount: rupeesToPaise('-500.25', -1e12),
      }),
    );
    await ok(await call({ action: 'finalize', id: invoice }));
    const saved = await one('select status,total,snapshot from invoices where id=$1', [invoice]);
    expect(saved).toMatchObject({ status: 'finalized', total: 1450075 });
    expect(saved.snapshot).toMatchObject({
      customer: { name: 'Client A — fixture' },
      tax_amount: 0,
    });
    expect(
      (
        await call({
          action: 'adjust',
          id: invoice,
          description: 'Edit after finalization',
          amount: 100,
        })
      ).status,
    ).toBe(400);
    expect(
      Number(
        (await one('select sum(amount) as total from event_expenses where event_id=$1', [event]))
          .total,
      ),
    ).toBe(450050);
  });
  it('records partial and final manual payments exactly once and prevents overpayment', async () => {
    const payment = await ok(
      await call({
        action: 'payment',
        id: invoice,
        amount: advance,
        method: 'upi',
        reference: 'Fixture advance',
        key: paidKey,
      }),
    );
    expect(
      await ok(
        await call({
          action: 'payment',
          id: invoice,
          amount: advance,
          method: 'upi',
          reference: 'Fixture advance',
          key: paidKey,
        }),
      ),
    ).toBe(payment);
    expect(
      await one('select paid,balance from invoice_balances where id=$1', [invoice]),
    ).toMatchObject({ paid: '500025', balance: '950050' });
    expect(
      (
        await call({
          action: 'payment',
          id: invoice,
          amount: 950051,
          method: 'cash',
          reference: 'Too much',
          key: randomUUID(),
        })
      ).status,
    ).toBe(400);
    await ok(
      await call({
        action: 'payment',
        id: invoice,
        amount: 950050,
        method: 'bank',
        reference: 'Fixture remainder',
        key: randomUUID(),
      }),
    );
    expect(
      await one('select paid,balance from invoice_balances where id=$1', [invoice]),
    ).toMatchObject({ paid: '1450075', balance: '0' });
    expect((await query('select id from payments')).length).toBe(2);
    expect(
      (
        await call({
          action: 'payment',
          id: invoice,
          amount: 1,
          method: 'cash',
          reference: 'Already paid',
          key: randomUUID(),
        })
      ).status,
    ).toBe(400);
    const overview = (await one('select studio_overview() as value')).value;
    expect(overview).toMatchObject({
      revenue_month: 1450075,
      received_month: 1450075,
      outstanding: 0,
    });
  });
  it('preserves authorization, rejects cross-origin calls and never uses live integrations', async () => {
    await as('accountant');
    expect((await eventsFor(client)).status).toBe(403);
    expect(await query('select id from events')).toEqual([]);
    expect(await query('select id from invoices')).toHaveLength(1);
    await as('editor');
    expect(
      (
        await call({
          action: 'invoice',
          customer_id: client,
          event_id: event,
          description: 'Unauthorized fixture',
          amount: 100,
        })
      ).status,
    ).toBe(403);
    expect(await query('select id from invoices')).toEqual([]);
    await as('anon');
    expect((await eventsFor(client)).status).toBe(401);
    await as('owner');
    expect(
      (
        await call(
          {
            action: 'payment',
            id: invoice,
            amount: 1,
            method: 'cash',
            reference: 'cross origin',
            key: randomUUID(),
          },
          'https://other.example',
        )
      ).status,
    ).toBe(403);
    expect(mocks.service).not.toHaveBeenCalled();
    expect(mocks.razorpay).not.toHaveBeenCalled();
  });
  async function newQuote(name: string) {
    return ok(
      await call({
        action: 'save_quote',
        id: '',
        customer_id: other,
        name,
        valid_until: '2027-12-31',
        items,
      }),
    );
  }
  async function accept(id: string) {
    await ok(await call({ action: 'quote_status', id, status: 'sent' }));
    await ok(await call({ action: 'quote_status', id, status: 'accepted' }));
  }
  async function book(id: string) {
    return ok(await call({ action: 'booking', id, date: '2027-12-15', venue: 'Fixture venue' }));
  }
  const convert = (id: string) => call({ action: 'invoice_from_quote', id });
  it('rejects unaccepted, unbooked and already billed quotations', async () => {
    const unbooked = await newQuote('Not booked fixture');
    expect((await convert(unbooked)).status).toBe(400);
    await accept(unbooked);
    const response = await convert(unbooked);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/booking/i);
    const existing = await convert(quote);
    expect(existing.status).toBe(400);
    expect((await existing.json()).error).toMatch(/already exists/i);
    expect((await query('select id from invoices')).length).toBe(1);
    const rejected = await newQuote('Rejected fixture');
    await ok(await call({ action: 'quote_status', id: rejected, status: 'sent' }));
    await ok(await call({ action: 'quote_status', id: rejected, status: 'rejected' }));
    expect((await convert(rejected)).status).toBe(400);
  });
  it('copies the exact accepted lines, uses billing settings and returns one invoice on retries', async () => {
    const id = await newQuote('Conversion fixture');
    await accept(id);
    const eventId = await book(id);
    const original = await one('select snapshot,status,total from quotations where id=$1', [id]);
    await query(
      `update site_settings set private=private||'{"tax_bps":1800,"gstin":"24ABCDE1234F1Z5","due_days":10}'::jsonb where id=1`,
    );
    await as('accountant');
    const created = await ok(await convert(id));
    expect(created).toMatchObject({
      created: true,
      status: 'draft',
      subtotal: 1500100,
      tax_amount: 270018,
      total: 1770118,
    });
    expect(created.due_date).toBe((await one('select (current_date+10)::text as due')).due);
    const saved = await one(
      'select quotation_id,customer_id,event_id,status,total,snapshot from invoices where id=$1',
      [created.id],
    );
    expect(saved).toMatchObject({
      quotation_id: id,
      customer_id: other,
      event_id: eventId,
      status: 'draft',
      total: 1770118,
    });
    expect(saved.snapshot).toMatchObject({ items: (original.snapshot as Row).items });
    expect(
      await query(
        'select description,quantity,unit_price,amount from invoice_items where invoice_id=$1 order by description',
        [created.id],
      ),
    ).toEqual([
      { ...items[0], amount: 1200050 },
      { ...items[1], amount: 300050 },
    ]);
    expect(await one('select snapshot,status,total from quotations where id=$1', [id])).toEqual(
      original,
    );
    const retry = await ok(await convert(id));
    expect(retry).toMatchObject({ id: created.id, created: false, total: 1770118 });
    expect(await query('select id from invoices where quotation_id=$1', [id])).toHaveLength(1);
    const filtered = await listRecords(
      new Request(origin + '/api/admin/invoices?invoice=' + created.id),
      { params: Promise.resolve({ module: 'invoices' }) },
    );
    expect(await ok(filtered)).toMatchObject([{ id: created.id, quotation_id: id }]);
    const invalidFilter = await listRecords(
      new Request(origin + '/api/admin/invoices?invoice=invalid'),
      { params: Promise.resolve({ module: 'invoices' }) },
    );
    expect(invalidFilter.status).toBe(400);

    await ok(await call({ action: 'finalize', id: created.id }));
    expect(await ok(await convert(id))).toMatchObject({
      id: created.id,
      created: false,
      status: 'finalized',
    });
    await expect(
      db.query('update invoice_items set amount=0 where invoice_id=$1', [created.id]),
    ).resolves.toMatchObject({ affectedRows: 0 });
    await as('owner');
    await query(
      `update site_settings set private=private||'{"tax_bps":0,"due_days":7}'::jsonb where id=1`,
    );
    expect(mocks.service).not.toHaveBeenCalled();
    expect(mocks.razorpay).not.toHaveBeenCalled();
  });
  it('does not create a draft for a cancelled event or an editor, and the database independently checks permissions', async () => {
    const id = await newQuote('Cancelled fixture');
    await accept(id);
    const eventId = await book(id);
    await query("update events set status='cancelled' where id=$1", [eventId]);
    expect((await convert(id)).status).toBe(400);
    expect(await query('select id from invoices where quotation_id=$1', [id])).toEqual([]);
    await as('editor');
    expect((await convert(id)).status).toBe(403);
    await expect(db.query('select create_invoice_from_quotation($1)', [id])).rejects.toThrow(
      'Forbidden',
    );
    await as('anon');
    expect((await convert(id)).status).toBe(401);
    await expect(db.query('select create_invoice_from_quotation($1)', [id])).rejects.toThrow(
      /permission denied/,
    );
    await as('owner');
    expect((await call({ action: 'invoice_from_quote', id }, 'https://other.example')).status).toBe(
      403,
    );
    expect((await convert('invalid')).status).toBe(400);
  });
  it('rejects legacy non-itemized quotes and rolls back conversion when billing configuration is invalid', async () => {
    await as('owner');
    const id = await newQuote('Invalid billing configuration fixture');
    await accept(id);
    const eventId = await book(id);
    await query(
      `update site_settings set private=private||'{"tax_bps":1800,"gstin":""}'::jsonb where id=1`,
    );
    expect((await convert(id)).status).toBe(400);
    expect(
      await query('select id from invoices where quotation_id=$1 or event_id=$2', [id, eventId]),
    ).toEqual([]);
    await query(`update site_settings set private=private||'{"tax_bps":0}'::jsonb where id=1`);
    // Simulate an old quotation created before itemized quotation support.
    await db.exec('reset role');
    const legacyEvent = (
      await one(
        "insert into events(customer_id,name,event_date,status,agreed_amount)values($1,'Legacy fixture','2027-12-15','confirmed',10000)returning id",
        [other],
      )
    ).id;
    const legacy = (
      await one(
        `insert into quotations(customer_id,event_id,name,status,valid_until,total,snapshot)values($1,$2,'Legacy quote fixture','accepted','2027-12-31',10000,'{"description":"Legacy fixture"}')returning id`,
        [other, legacyEvent],
      )
    ).id;
    await as('owner');
    const rejected = await convert(String(legacy));
    expect(rejected.status).toBe(400);
    expect((await rejected.json()).error).toMatch(/no saved line items/);
    expect(
      await query('select id from invoices where quotation_id=$1 or event_id=$2', [
        legacy,
        legacyEvent,
      ]),
    ).toEqual([]);
  });
});
