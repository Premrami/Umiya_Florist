-- READ ONLY. Run before/after release; never executes a submission RPC or processes alerts.
-- Save results privately. Customer activity can increase aggregate row counts between runs.
begin transaction read only;
set local statement_timeout = '15s';
select current_database() as database_name,current_user as connection_role,
       current_setting('server_version') as postgres_version;
select p.oid::regprocedure as signature,p.prorettype::regtype as returns,
       pg_get_userbyid(p.proowner) as owner,p.prosecdef as security_definer,
       p.proconfig as function_settings,md5(pg_get_functiondef(p.oid)) as definition_hash
from pg_proc p where p.oid=to_regprocedure('public.submit_inquiry(jsonb,text)');
-- Expected: anon=false, authenticated=false, service_role=true. Owner execution is implicit.
select r.rolname,has_function_privilege(r.oid,to_regprocedure('public.submit_inquiry(jsonb,text)'),'execute') as can_execute
from pg_roles r where r.rolname in ('anon','authenticated','service_role') order by r.rolname;
select case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       a.privilege_type,a.is_grantable
from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
where p.oid=to_regprocedure('public.submit_inquiry(jsonb,text)');
select c.relname,c.relrowsecurity as rls_enabled,c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('customers','inquiries','inquiry_limits','inquiry_notifications','profiles') order by c.relname;
select tablename,policyname,roles,cmd,qual,with_check from pg_policies
where schemaname='public' and tablename in ('customers','inquiries','inquiry_limits','inquiry_notifications','profiles') order by tablename,policyname;
select conrelid::regclass as table_name,conname,pg_get_constraintdef(oid) as definition
from pg_constraint where conrelid in ('public.inquiries'::regclass,'public.inquiry_notifications'::regclass)
  and contype in ('p','u','f') order by conrelid,conname;
select column_name,data_type,is_nullable from information_schema.columns
where table_schema='public' and table_name='inquiries' and column_name='idempotency_key';
select tgname,tgenabled,pg_get_triggerdef(oid) as definition
from pg_trigger where tgrelid='public.inquiries'::regclass and not tgisinternal order by tgname;
-- Aggregates only: no customer names, contact information, messages or UUIDs.
select (select count(*) from public.customers) as customers,
       (select count(*) from public.inquiries) as inquiries,
       (select count(*) from public.inquiry_notifications) as notification_jobs,
       (select count(*) from public.inquiries where idempotency_key is null) as missing_keys,
       (select count(*) from (select idempotency_key from public.inquiries group by idempotency_key having count(*)>1) d) as duplicate_keys;
select channel,status,count(*) as jobs,min(created_at) as oldest_job,max(updated_at) as latest_update
from public.inquiry_notifications group by channel,status order by channel,status;
select e.extname,e.extversion,n.nspname as statistics_schema
from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pg_stat_statements';
select current_setting('track_functions') as function_statistics_setting;
commit;
