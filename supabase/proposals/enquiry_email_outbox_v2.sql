-- REVIEW ONLY: do not apply to production. Replaces the earlier, unapplied draft.
-- No changes to existing Twilio tables, functions or triggers. No historical backfill.
begin;

create table public.inquiry_email_activation (
  id integer primary key check (id = 1),
  enabled boolean not null default false,
  enabled_since timestamptz,
  check (not enabled or enabled_since is not null)
);
insert into public.inquiry_email_activation (id, enabled) values (1, false);
alter table public.inquiry_email_activation enable row level security;
revoke all on table public.inquiry_email_activation from public, anon, authenticated, service_role;
grant select, update on table public.inquiry_email_activation to service_role;

create table public.inquiry_email_outbox (
  inquiry_id uuid primary key references public.inquiries(id) on delete cascade,
  status text not null default 'pending' check (status in (
    'pending', 'processing', 'disabled', 'not_configured', 'provider_accepted',
    'delivered', 'failed', 'uncertain', 'bounced'
  )),
  attempt_id uuid,
  locked_at timestamptz,
  provider_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_error text
);
alter table public.inquiry_email_outbox enable row level security;
revoke all on table public.inquiry_email_outbox from public, anon, authenticated, service_role;
create policy inquiry_email_owner_read on public.inquiry_email_outbox
  for select to authenticated using (public.has_permission('owner'));
grant select on table public.inquiry_email_outbox to authenticated, service_role;

-- A new enquiry queues at most one email, and only during an approved activation window.
create function public.queue_inquiry_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.inquiry_email_activation a
    where a.id = 1 and a.enabled and a.enabled_since <= now()) then
    insert into public.inquiry_email_outbox (inquiry_id) values (new.id)
      on conflict (inquiry_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.queue_inquiry_email() from public, anon, authenticated, service_role;
create trigger queue_admin_email after insert on public.inquiries
  for each row execute function public.queue_inquiry_email();

-- A single atomic claim; concurrent requests cannot claim the same pending row.
-- Old activation windows are excluded. Stale attempts are never automatically resent.
create function public.claim_inquiry_email(p_inquiry_id uuid)
returns table (inquiry_id uuid, attempt_id uuid, event_type text)
language plpgsql security definer set search_path = '' as $$
begin
  if p_inquiry_id is null then return; end if;
  update public.inquiry_email_outbox q
  set status = 'uncertain', updated_at = now(),
      last_error = 'Previous attempt unconfirmed; reconcile with provider before retry.'
  where q.inquiry_id = p_inquiry_id and q.status = 'processing'
    and q.locked_at < now() - interval '5 minutes';

  return query
    with claimed as (
      update public.inquiry_email_outbox q
      set status = 'processing', attempt_id = gen_random_uuid(),
          locked_at = now(), updated_at = now()
      where q.inquiry_id = p_inquiry_id and q.status = 'pending'
        and exists (select 1 from public.inquiry_email_activation a
          where a.id = 1 and a.enabled and a.enabled_since <= q.created_at)
      returning q.inquiry_id, q.attempt_id
    )
    select c.inquiry_id, c.attempt_id, i.type::text
    from claimed c join public.inquiries i on i.id = c.inquiry_id;
end;
$$;
revoke all on function public.claim_inquiry_email(uuid) from public, anon, authenticated, service_role;
grant execute on function public.claim_inquiry_email(uuid) to service_role;

-- Only the current lease can record a provider result, and acceptance is not delivery.
create function public.record_inquiry_email_result(
  p_inquiry_id uuid, p_attempt_id uuid, p_status text, p_provider_id text, p_last_error text
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in (
    'disabled', 'not_configured', 'provider_accepted', 'failed', 'uncertain'
  ) then raise exception 'Invalid email outcome'; end if;
  if p_status = 'provider_accepted' then
    if p_provider_id is null or p_provider_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or p_last_error is not null then raise exception 'Invalid provider acceptance'; end if;
  elsif p_provider_id is not null then raise exception 'Unexpected provider ID'; end if;

  update public.inquiry_email_outbox q
  set status = p_status, provider_id = p_provider_id,
      last_error = left(p_last_error, 300), updated_at = now()
  where q.inquiry_id = p_inquiry_id and q.attempt_id = p_attempt_id and q.status = 'processing';
  return found;
end;
$$;
revoke all on function public.record_inquiry_email_result(uuid, uuid, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.record_inquiry_email_result(uuid, uuid, text, text, text)
  to service_role;

-- Activation remains FALSE. No send, scheduler, manual retry or webhook is installed.
-- Requires isolated DB tests, a fresh backup and separately approved production readiness.
commit;
