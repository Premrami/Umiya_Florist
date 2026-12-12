-- Run only after explicit rollback approval. Prefer the captured live definition if it differs.
-- Function-only rollback: does not remove or restore any customer or enquiry records.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
create or replace function public.submit_inquiry(p_payload jsonb,p_rate_key text) returns uuid language plpgsql security definer set search_path=public as $$declare result uuid;lim inquiry_limits;begin
perform pg_advisory_xact_lock(hashtext(p_rate_key));select * into lim from inquiry_limits where key=p_rate_key;
if lim.window_start>now()-interval '15 minutes' and lim.hits>=5 then raise exception 'Too many inquiries';end if;
insert into inquiry_limits(key,window_start,hits) values(p_rate_key,now(),1) on conflict(key) do update set hits=case when inquiry_limits.window_start<now()-interval '15 minutes' then 1 else inquiry_limits.hits+1 end,window_start=case when inquiry_limits.window_start<now()-interval '15 minutes' then now() else inquiry_limits.window_start end;
insert into inquiries(name,phone,email,type,message,details,marketing_consent,consent_at,idempotency_key) values(p_payload->>'name',p_payload->>'phone',p_payload->>'email',p_payload->>'type',p_payload->>'message',p_payload-'name'-'phone'-'email'-'message'-'idempotency_key',coalesce((p_payload->>'marketing_consent')::boolean,false),case when (p_payload->>'marketing_consent')::boolean then now() end,(p_payload->>'idempotency_key')::uuid) on conflict(idempotency_key) do nothing returning id into result;
if result is null then select id into result from inquiries where idempotency_key=(p_payload->>'idempotency_key')::uuid;end if;return result;end$$;
revoke execute on function public.submit_inquiry(jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_inquiry(jsonb,text) to service_role;
commit;
