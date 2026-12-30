import { authorize, apiError } from '@/lib/auth';
import { documentPdf } from '@/lib/pdf';
import { z } from 'zod';
export async function GET(req: Request) {
  try {
    const { db } = await authorize('finance'),
      u = new URL(req.url),
      id = z.uuid().parse(u.searchParams.get('id')),
      quote = u.searchParams.get('kind') === 'quotation';
    const { data: record, error } = await db
      .from(quote ? 'quotations' : 'invoices')
      .select('*')
      .eq('id', id)
      .single();
    if (error || !record) throw new Error('Missing document');

    const draft = record.status === 'draft';
    let snapshot = record.snapshot;
    if (draft) {
      // Only drafts use current billing information. Issued documents retain their saved snapshot.
      const [customer, settings] = await Promise.all([
        db
          .rpc('billing_customers')
          .select('name,billing_address')
          .eq('id', record.customer_id)
          .single(),
        db.from('public_site_settings').select('public').single(),
      ]);
      if (customer.error || !customer.data || settings.error || !settings.data)
        throw new Error('Missing draft billing details');
      snapshot = {
        ...snapshot,
        customer: customer.data,
        issuer: {
          ...settings.data.public,
          ...(!quote ? { gstin: snapshot?.gstin } : {}),
        },
      };

      if (!quote) {
        const [items, adjustments] = await Promise.all([
          db
            .from('invoice_items')
            .select('description,quantity,unit_price,amount')
            .eq('invoice_id', id)
            .order('id'),
          db
            .from('invoice_adjustments')
            .select('description,amount')
            .eq('invoice_id', id)
            .order('created_at')
            .order('id'),
        ]);
        if (items.error || !items.data || adjustments.error || !adjustments.data)
          throw new Error('Missing draft invoice lines');
        const subtotal =
          items.data.reduce((sum, item) => sum + item.amount, 0) +
          adjustments.data.reduce((sum, item) => sum + item.amount, 0);
        if (subtotal + (snapshot.tax_amount ?? 0) !== record.total)
          throw new Error('Draft invoice changed; retry');
        snapshot = { ...snapshot, items: items.data, adjustments: adjustments.data };
      }
    }

    // Never substitute gross payments for the authoritative refund- and credit-aware balance.
    const balance = quote
      ? null
      : await db
          .from('invoice_balances')
          .select('total,paid,credits,balance')
          .eq('id', id)
          .single();
    if (balance && (balance.error || !balance.data || balance.data.total !== record.total))
      throw new Error('Invoice balance unavailable; retry');
    const bytes = await documentPdf(
      { ...record, snapshot, ...balance?.data },
      quote ? (draft ? 'Draft quotation' : 'Quotation') : draft ? 'Draft invoice' : 'Invoice',
    );
    return new Response(Buffer.from(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="UF-${record.number}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
