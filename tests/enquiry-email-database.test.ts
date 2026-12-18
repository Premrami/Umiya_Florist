import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

// In-memory PostgreSQL only. No Supabase client, network connection, or email sending.
let db: PGlite;
const owner = '11111111-1111-4111-8111-111111111111';
const editor = '22222222-2222-4222-8222-222222222222';
let historicalId: string;
let legacyDefinitions: unknown[];
let legacyJobs: unknown[];

async function role(name: 'postgres' | 'anon' | 'authenticated' | 'service_role', id = '') {
  await db.exec(`reset role;set role ${name};select set_config('request.jwt.claim.sub','${id}',false)`);
}

async function submit(key = randomUUID()) {
  const payload = {
    name: 'Email outbox test fixture',
    phone: '+12025550123',
    type: 'Pooja Flower Subscription',
    message: 'Local database test only',
    frequency: 'Daily',
    flowers: 'Jasmine',
    address: 'Fixture address',
    marketing_consent: false,
    idempotency_key: key,
  };
  const result = await db.query<{ id: string }>(
    'select public.submit_inquiry($1::jsonb,$2) as id',
    [JSON.stringify(payload), 'email-test-' + key],
  );
  expect(result.rows[0].id).toBeTruthy();
  return result.rows[0].id;
}

async function legacyFunctions() {
  return (await db.query(
    "select p.oid::regprocedure::text as signature, pg_get_functiondef(p.oid) as definition, p.proacl::text as privileges from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('submit_inquiry','queue_inquiry_notifications','claim_inquiry_notifications') order by signature",
  )).rows;
}

async function activate(enabled: boolean) {
  await role('service_role');
  await db.query(
    "update public.inquiry_email_activation set enabled=$1, enabled_since=case when $1 then now() else enabled_since end where id=1",
    [enabled],
  );
}

async function claim(id: string) {
  return (await db.query<{ inquiry_id: string; attempt_id: string; event_type: string }>(
    'select * from public.claim_inquiry_email($1)', [id],
  )).rows;
}

async function outbox(id: string) {
  return (await db.query<{ status: string; provider_id: string | null; last_error: string | null }>(
    'select status,provider_id,last_error from public.inquiry_email_outbox where inquiry_id=$1',
    [id],
  )).rows;
}

async function record(id: string, attempt: string, status: string, providerId: string | null = null, error: string | null = null) {
  return (await db.query<{ saved: boolean }>(
    'select public.record_inquiry_email_result($1,$2,$3,$4,$5) as saved',
    [id, attempt, status, providerId, error],
  )).rows[0].saved;
}

async function channels(id: string) {
  return (await db.query<{ channel: string }>(
    'select channel from public.inquiry_notifications where inquiry_id=$1 order by channel',
    [id],
  )).rows.map((row) => row.channel);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;
      create schema auth;create schema storage;create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth,public,storage to anon,authenticated,service_role;
      grant execute on function auth.uid() to anon,authenticated,service_role;`,
  );
  for (const file of [
    '001_core.sql',
    '002_workflows.sql',
    '003_reporting.sql',
    '004_operations.sql',
    '005_quotations.sql',
    '006_communications.sql',
    '007_subscription_items.sql',
    '008_attachments.sql',
    '009_credits_refunds.sql',
    '010_net_reporting.sql',
    '011_billing_settings.sql',
    '012_billing_identity.sql',
    '013_delete_sections.sql',
    '014_inquiry_notifications.sql',
    '015_inquiry_retries.sql',
  ]) {
    await db.exec(
      (await readFile('supabase/migrations/' + file, 'utf8')).replace(
        'create extension if not exists pgcrypto;',
        '-- gen_random_uuid is built in to this PostgreSQL test runtime',
      ),
    );
  }
  // Existing database test harness grants. Apply BEFORE the proposal, never afterwards.
  await db.exec(`grant select,insert,update,delete on all tables in schema public to anon,authenticated,service_role;
    grant usage,select on all sequences in schema public to anon,authenticated,service_role;
    insert into auth.users(id) values('${owner}'),('${editor}');
    insert into profiles(id,display_name,role) values('${owner}','Test owner','owner'),('${editor}','Test editor','editor');`);
  await role('service_role');
  historicalId = await submit();
  await role('postgres');
  legacyDefinitions = await legacyFunctions();
  legacyJobs = (await db.query('select * from public.inquiry_notifications order by id')).rows;
  // Simulate inherited/default grants and verify the proposal explicitly removes them.
  await db.exec(`alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;`);
  await db.exec(await readFile('supabase/proposals/enquiry_email_outbox_v2.sql', 'utf8'));
}, 30000);

afterAll(async () => { await db?.close(); });

describe.sequential('enquiry email outbox (isolated real SQL)', () => {
  it('starts disabled with no backfill and preserves existing notification rows and functions', async () => {
    await role('postgres');
    expect((await db.query('select enabled,enabled_since from public.inquiry_email_activation')).rows)
      .toEqual([{ enabled: false, enabled_since: null }]);
    expect((await db.query('select * from public.inquiry_email_outbox')).rows).toHaveLength(0);
    expect((await db.query('select * from public.inquiry_notifications order by id')).rows).toEqual(legacyJobs);
    expect(await legacyFunctions()).toEqual(legacyDefinitions);
    expect(await channels(historicalId)).toEqual(['sms', 'whatsapp']);
    await role('service_role');
    const id = await submit();
    expect(await channels(id)).toEqual(['sms', 'whatsapp']);
    expect(await outbox(id)).toHaveLength(0);
    expect(await claim(id)).toHaveLength(0);
  });

  it('queues one email and keeps both original channels on a saved enquiry and its identical retry', async () => {
    await activate(true);
    const key = randomUUID();
    const id = await submit(key);
    expect(await submit(key)).toBe(id);
    expect(await channels(id)).toEqual(['sms', 'whatsapp']);
    expect(await outbox(id)).toEqual([{ status: 'pending', provider_id: null, last_error: null }]);
    expect(await outbox(historicalId)).toHaveLength(0);
    expect(await claim(historicalId)).toHaveLength(0);
    const claims = await claim(id);
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ inquiry_id: id, event_type: 'Pooja Flower Subscription' });
    expect(claims[0].attempt_id).toBeTruthy();
    expect(await claim(id)).toHaveLength(0);
    expect(await record(id, claims[0].attempt_id, 'failed', null, 'Fixture only')).toBe(true);
  });

  it('restricts reads and all claim/write operations to the intended roles', async () => {
    await activate(true);
    const id = await submit();
    await role('postgres');
    for (const name of ['anon', 'authenticated', 'service_role']) {
      const result = await db.query<{ claim: boolean; record: boolean; write: boolean; activation: boolean }>(
        `select has_function_privilege($1,'public.claim_inquiry_email(uuid)','EXECUTE') as claim,
          has_function_privilege($1,'public.record_inquiry_email_result(uuid,uuid,text,text,text)','EXECUTE') as record,
          has_table_privilege($1,'public.inquiry_email_outbox','UPDATE') as write,
          has_table_privilege($1,'public.inquiry_email_activation','UPDATE') as activation`, [name],
      );
      expect(result.rows[0]).toEqual({
        claim: name === 'service_role', record: name === 'service_role',
        write: false, activation: name === 'service_role',
      });
    }
    const rls = await db.query<{ relrowsecurity: boolean }>(
      "select relrowsecurity from pg_class where oid in ('public.inquiry_email_outbox'::regclass,'public.inquiry_email_activation'::regclass)",
    );
    expect(rls.rows).toHaveLength(2);
    expect(rls.rows.every((row) => row.relrowsecurity)).toBe(true);
    await role('anon');
    await expect(outbox(id)).rejects.toThrow();
    await expect(claim(id)).rejects.toThrow();
    await role('authenticated', editor);
    expect(await outbox(id)).toHaveLength(0);
    await expect(claim(id)).rejects.toThrow();
    await role('authenticated', owner);
    expect(await outbox(id)).toHaveLength(1);
    await expect(claim(id)).rejects.toThrow();
    await expect(db.query("update public.inquiry_email_outbox set status='delivered' where inquiry_id=$1", [id])).rejects.toThrow();
    await role('service_role');
    await expect(db.query("update public.inquiry_email_outbox set status='delivered' where inquiry_id=$1", [id])).rejects.toThrow();
    expect(await outbox(id)).toHaveLength(1);
  });

  it('rejects forged or invalid results and records acceptance only for the current claim', async () => {
    await activate(true);
    const id = await submit();
    const [job] = await claim(id);
    const provider = randomUUID();
    expect(await record(id, randomUUID(), 'provider_accepted', provider)).toBe(false);
    await expect(record(id, job.attempt_id, 'delivered')).rejects.toThrow();
    await expect(record(id, job.attempt_id, 'provider_accepted', 'invalid-id')).rejects.toThrow();
    await expect(record(id, job.attempt_id, 'failed', provider)).rejects.toThrow();
    expect((await outbox(id))[0].status).toBe('processing');
    expect(await record(id, job.attempt_id, 'provider_accepted', provider)).toBe(true);
    expect(await outbox(id)).toEqual([{ status: 'provider_accepted', provider_id: provider, last_error: null }]);
    expect(await record(id, job.attempt_id, 'failed', null, 'Late failure')).toBe(false);
    expect(await claim(id)).toHaveLength(0);
  });

  it('does not reclaim a stale or uncertain attempt', async () => {
    await activate(true);
    const id = await submit();
    const [job] = await claim(id);
    await role('postgres');
    await db.query("update public.inquiry_email_outbox set locked_at=now()-interval '6 minutes' where inquiry_id=$1", [id]);
    await role('service_role');
    expect(await claim(id)).toHaveLength(0);
    expect((await outbox(id))[0].status).toBe('uncertain');
    expect(await record(id, job.attempt_id, 'provider_accepted', randomUUID())).toBe(false);
    expect(await claim(id)).toHaveLength(0);
  });

  it('excludes previous activation windows, including pending jobs, and preserves the original channels', async () => {
    await activate(true);
    const old = await submit();
    await activate(false);
    expect(await claim(old)).toHaveLength(0);
    const disabled = await submit();
    expect(await outbox(disabled)).toHaveLength(0);
    expect(await channels(disabled)).toEqual(['sms', 'whatsapp']);
    await activate(true);
    // Ensure a strictly later cutoff even on a test clock with coarse precision.
    await db.query(`update public.inquiry_email_activation set enabled_since=greatest(now(),
      (select created_at + interval '1 microsecond' from public.inquiry_email_outbox where inquiry_id=$1)) where id=1`, [old]);
    expect(await claim(old)).toHaveLength(0);
    expect(await claim(disabled)).toHaveLength(0);
    expect(await claim(historicalId)).toHaveLength(0);
  });

  it('cascades deletion for fixture jobs without modifying legacy queue functions', async () => {
    await activate(true);
    const id = await submit();
    expect(await outbox(id)).toHaveLength(1);
    expect(await channels(id)).toEqual(['sms', 'whatsapp']);
    await role('postgres');
    await db.query('delete from public.inquiries where id=$1', [id]);
    expect(await outbox(id)).toHaveLength(0);
    expect(await channels(id)).toHaveLength(0);
    expect(await legacyFunctions()).toEqual(legacyDefinitions);
    await activate(false);
  });
});
