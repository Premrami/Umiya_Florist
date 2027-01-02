// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement('img', { src, alt }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));
import { Admin } from '../src/components/admin';
import { StudioDataCache } from '../src/components/studio-data-cache';
const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const firstEvent = '33333333-3333-4333-8333-333333333333';
const secondEvent = '44444444-4444-4444-8444-444444444444';
const response = (data: unknown) =>
  new Response(JSON.stringify({ data, count: Array.isArray(data) ? data.length : 0 }));
function setup(
  module: string,
  role = 'owner',
  rows: unknown[] = [],
  actionResult: unknown = 'saved',
  invoiceId?: string,
) {
  const writes: Record<string, unknown>[] = [];
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.includes('kind=invoice_events')) {
      return response(
        path.includes(first)
          ? [{ id: firstEvent, name: 'Birthday', event_date: '2027-02-13' }]
          : [{ id: secondEvent, name: 'Wedding', event_date: '2027-02-14' }],
      );
    }
    if (path === '/api/admin/lookups')
      return response([
        { id: first, name: 'Client A' },
        { id: second, name: 'Client B' },
      ]);
    if (init?.method === 'POST') {
      writes.push(JSON.parse(String(init.body)));
      return actionResult instanceof Response ? actionResult.clone() : response(actionResult);
    }
    if (path.startsWith('/api/admin/' + module + '?')) return response(rows);
    return response([]);
  });
  vi.stubGlobal('fetch', fetcher);
  render(
    <StudioDataCache>
      <Admin
        module={module}
        profile={{ id: 'fixture-owner', role, display_name: 'Fixture' }}
        invoiceId={invoiceId}
      />
    </StudioDataCache>,
  );
  return { writes, fetcher };
}
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it('selects events for each client, resets the event when the client changes, and saves rupees as paise', async () => {
  const { writes } = setup('invoices');
  fireEvent.click(await screen.findByRole('button', { name: 'Create invoice' }));
  await screen.findByRole('option', { name: 'Client A' });
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: first } });
  await screen.findByRole('option', { name: 'Birthday · 13/02/2027' });
  fireEvent.change(screen.getByLabelText('Event (optional)'), { target: { value: firstEvent } });
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: second } });
  await screen.findByRole('option', { name: 'Wedding · 14/02/2027' });
  expect((screen.getByLabelText('Event (optional)') as HTMLSelectElement).value).toBe('');
  expect(screen.queryByRole('option', { name: /Birthday/ })).toBeNull();
  fireEvent.change(screen.getByLabelText('Event (optional)'), { target: { value: secondEvent } });
  fireEvent.change(screen.getByLabelText('Item / service description'), {
    target: { value: 'Wedding flowers' },
  });
  fireEvent.change(screen.getByLabelText('Amount (₹)'), { target: { value: '15000.25' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({
    action: 'invoice',
    customer_id: second,
    event_id: secondEvent,
    amount: 1500025,
  });
});
it('preserves accountant access without querying operations data', async () => {
  const { fetcher, writes } = setup('invoices', 'accountant');
  fireEvent.click(await screen.findByRole('button', { name: 'Create invoice' }));
  await screen.findByRole('option', { name: 'Client A' });
  expect(screen.getByLabelText('Event reference (optional)')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: first } });
  fireEvent.change(screen.getByLabelText('Item / service description'), {
    target: { value: 'Flowers' },
  });
  fireEvent.change(screen.getByLabelText('Amount (₹)'), { target: { value: '100' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({ event_id: '', amount: 10000 });
  expect(fetcher.mock.calls.some(([path]) => path.includes('kind=invoice_events'))).toBe(false);
});

it('edits an existing quotation in rupees, with an exact total and integer API payload', async () => {
  const { writes } = setup('quotations', 'owner', [
    {
      id: firstEvent,
      number: 1,
      name: 'Birthday quote',
      customer_id: first,
      valid_until: '2027-02-13',
      status: 'draft',
      total: 3000050,
      snapshot: { items: [{ description: 'Decoration', quantity: 2, unit_price: 1500025 }] },
    },
  ]);
  await screen.findByText('Birthday quote');
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  const price = screen.getByLabelText('Line 1 unit price') as HTMLInputElement;
  expect(price.value).toBe('15000.25');
  fireEvent.change(price, { target: { value: '15000.29' } });
  expect(screen.getByText('Total: ₹30,000.58')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Save quotation draft' }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({
    action: 'save_quote',
    id: firstEvent,
    items: [{ description: 'Decoration', quantity: 2, unit_price: 1500029 }],
  });
});

const acceptedQuote = {
  id: firstEvent,
  number: 7,
  name: 'Booked birthday fixture',
  customer_id: first,
  event_id: secondEvent,
  status: 'accepted',
  total: 3000050,
  valid_until: '2027-02-13',
  snapshot: {
    items: [{ description: 'Decoration', quantity: 2, unit_price: 1500025, amount: 3000050 }],
  },
};
it('reviews accepted booked quotations and sends only the quote ID for a draft, then opens the exact invoice', async () => {
  const { writes } = setup('quotations', 'owner', [acceptedQuote], {
    id: second,
    number: 9,
    created: true,
    status: 'draft',
    subtotal: 3000050,
    tax_amount: 0,
    total: 3000050,
    due_date: '2027-02-20',
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Create invoice' }));
  expect(screen.getByText('Decoration')).toBeTruthy();
  expect(screen.getByText('Quotation subtotal: ₹30,000.50')).toBeTruthy();
  expect(writes).toHaveLength(0);
  const create = screen.getByRole('button', { name: 'Create draft invoice' });
  fireEvent.click(create);
  fireEvent.click(create);
  await screen.findByText('Draft invoice created.');
  expect(writes).toEqual([{ action: 'invoice_from_quote', id: firstEvent }]);
  expect(screen.getByRole('link', { name: 'Open invoice' }).getAttribute('href')).toBe(
    '/admin/invoices?invoice=' + second,
  );
});
it('does not offer invoice conversion before acceptance and booking', async () => {
  setup('quotations', 'owner', [
    { ...acceptedQuote, id: first, name: 'Unbooked', event_id: null },
    { ...acceptedQuote, id: second, name: 'Draft fixture', status: 'draft' },
    { ...acceptedQuote, id: secondEvent, name: 'Rejected fixture', status: 'rejected' },
  ]);
  await screen.findByText('Unbooked');
  expect(screen.queryByRole('button', { name: 'Create invoice' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Confirm event booking' })).toBeTruthy();
});
it('keeps the review open and shows the conflict without navigating or finalizing', async () => {
  const { writes } = setup(
    'quotations',
    'accountant',
    [acceptedQuote],
    new Response(JSON.stringify({ error: 'An invoice already exists for this event.' }), {
      status: 400,
    }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Create invoice' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create draft invoice' }));
  expect((await screen.findByRole('alert')).textContent).toContain(
    'An invoice already exists for this event.',
  );
  expect(screen.queryByRole('link', { name: 'Open invoice' })).toBeNull();
  expect(writes).toHaveLength(1);
});
it('loads the exact invoice selected by the conversion result and provides a way back', async () => {
  const { fetcher } = setup('invoices', 'owner', [], 'saved', second);
  await waitFor(() =>
    expect(fetcher.mock.calls.some(([path]) => path.includes('&invoice=' + second))).toBe(true),
  );
  expect(screen.getByRole('link', { name: 'View all invoices' }).getAttribute('href')).toBe(
    '/admin/invoices',
  );
});
