-- Additive release: apply only after reviewing and backing up the target database.
begin;

alter table public.invoices
  add column quotation_id uuid references public.quotations(id),
  add constraint invoices_quotation_once unique (quotation_id);

-- The accepted quotation is authoritative. A draft is created in one transaction,
-- and repeated requests return the same invoice (including after finalization).
create function public.create_invoice_from_quotation(p_id uuid)
returns jsonb
language plpgsql security definer set search_path=public
as $$
declare
  q quotations;
  e events;
  inv invoices;
  items jsonb;
  subtotal numeric;
  was_created boolean := false;
begin
  if not has_permission('finance') then raise exception 'Forbidden'; end if;
  select * into q from quotations where id=p_id for update;
  if not found or q.status<>'accepted' then
    raise exception 'Accepted quotation required';
  end if;
  select * into inv from invoices where quotation_id=q.id;
  if not found then
    if q.event_id is null then raise exception 'Confirm the event booking first'; end if;
    select * into e from events where id=q.event_id for update;
    if not found or e.customer_id<>q.customer_id or e.status not in ('confirmed','planning','in_progress','completed') then
      raise exception 'Valid matching event required';
    end if;

    -- Conservative: do not silently rebill an event that already has an invoice.
    if exists(select 1 from invoices where event_id=e.id and status<>'void') then
      raise exception 'Event already has an active invoice';
    end if;

    items := q.snapshot->'items';
    if jsonb_typeof(items) is distinct from 'array' then
      raise exception 'Itemized quotation required';
    end if;
    if jsonb_array_length(items) not between 1 and 100 then
      raise exception 'Itemized quotation required';
    end if;
    if exists (
      select 1 from jsonb_to_recordset(items)
        as x(description text, quantity integer, unit_price bigint, amount bigint)
      where description is null or length(btrim(description)) not between 1 and 1000
        or quantity is null or quantity not between 1 and 10000
        or unit_price is null or unit_price not between 0 and 1000000000000
        or amount is distinct from quantity::numeric * unit_price
    ) then raise exception 'Invalid quotation lines'; end if;
    select sum(amount) into subtotal
      from jsonb_to_recordset(items) as x(amount bigint);
    if subtotal is distinct from q.total::numeric or subtotal>1000000000000 then
      raise exception 'Invalid quotation total';
    end if;

    insert into invoices(customer_id,event_id,quotation_id,total,due_date,snapshot)
      values(q.customer_id,e.id,q.id,q.total,current_date+7,
        jsonb_build_object('items',items,'quotation_number',q.number))
      returning * into inv;
    insert into invoice_items(invoice_id,description,quantity,unit_price,amount)
      select inv.id,description,quantity,unit_price,amount
      from jsonb_to_recordset(items)
        as x(description text,quantity integer,unit_price bigint,amount bigint);
    -- Reuse the existing due-date, GST and snapshot logic; never finalize here.
    perform recalculate_invoice(inv.id);
    select * into strict inv from invoices where id=inv.id;
    was_created := true;
  end if;
  return jsonb_build_object(
    'id',inv.id,'number',inv.number,'status',inv.status,'total',inv.total,
    'due_date',inv.due_date,'created',was_created,
    'subtotal',inv.snapshot->'subtotal','tax_amount',inv.snapshot->'tax_amount'
  );
end;
$$;
revoke all on function public.create_invoice_from_quotation(uuid) from public,anon;
grant execute on function public.create_invoice_from_quotation(uuid) to authenticated;

commit;
