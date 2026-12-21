// Isolated loopback-only test double. Never uses .env files, live credentials or customer data.
import { createServer } from 'node:http';
import { generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
const port = Number(process.env.FIXTURE_PORT ?? 3211);
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = {
  ...publicKey.export({ format: 'jwk' }),
  kid: 'local-fixture',
  alg: 'ES256',
  use: 'sig',
};
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'owner@example.test',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};
let active = false;
let failRead = false;
let calls = [];
const records = new Map();
const db = new PGlite();
await db.exec(
  `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema auth,public,storage to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;`,
);
for (const file of readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  await db.exec(
    readFileSync('supabase/migrations/' + file, 'utf8').replace(
      'create extension if not exists pgcrypto;',
      '-- built in',
    ),
  );
}
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const head = Buffer.from(
    JSON.stringify({ alg: 'ES256', kid: 'local-fixture', typ: 'JWT' }),
  ).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      sub: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      iss: `http://127.0.0.1:${port}/auth/v1`,
      iat: now,
      exp: now + 3600,
      session_id: user.id,
      aal: 'aal1',
    }),
  ).toString('base64url');
  return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
function authorized(req) {
  const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
  const [head, body, signature] = token.split('.');
  return (
    active &&
    signature &&
    verify(
      'sha256',
      Buffer.from(`${head}.${body}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    )
  );
}
createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const path = url.pathname;
  let body = '';
  for await (const part of req) body += part;
  const input = body ? JSON.parse(body) : {};
  const send = (status, data, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    res.end(JSON.stringify(data));
  };
  if (path === '/__fixture') {
    if (req.method === 'POST') {
      calls = [];
      if (input.resetLimits) await db.exec('delete from inquiry_limits');
      failRead = input.failRead ?? false;
    }
    return send(200, {
      calls,
      saved: (await db.query('select count(*)::int as count from inquiries')).rows[0].count,
      queued: (await db.query('select count(*)::int as count from inquiry_notifications')).rows[0]
        .count,
    });
  }
  calls.push({ method: req.method, path });
  // Same configurable service latency for before/after comparisons.
  await new Promise((resolve) => setTimeout(resolve, Number(process.env.FIXTURE_DELAY_MS ?? 80)));
  if (path.endsWith('/.well-known/jwks.json')) return send(200, { keys: [jwk] });
  if (path === '/auth/v1/token') {
    if (
      input.password !== 'local-fixture-password' &&
      input.refresh_token !== 'local-fixture-refresh'
    )
      return send(400, { msg: 'Invalid credentials', code: 'invalid_credentials' });
    active = true;
    return send(200, {
      access_token: jwt(),
      refresh_token: 'local-fixture-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user,
    });
  }
  if (path === '/auth/v1/logout') {
    active = false;
    return send(200, {});
  }
  if (path === '/auth/v1/user') {
    if (failRead) return send(503, { msg: 'Fixture outage' });
    return authorized(req)
      ? send(200, user)
      : send(401, { msg: 'Invalid session', code: 'session_not_found' });
  }
  if (path === '/rest/v1/rpc/submit_inquiry') {
    if (req.headers.apikey !== 'local-service-fixture') return send(403, { message: 'Forbidden' });
    try {
      const result = await db.query('select submit_inquiry($1::jsonb,$2) as id', [
        JSON.stringify(input.p_payload),
        input.p_rate_key,
      ]);
      return send(200, result.rows[0].id);
    } catch {
      return send(400, { message: 'Too many inquiries' });
    }
  }
  if (path === '/rest/v1/rpc/claim_inquiry_notifications') return send(200, []);
  if (path === '/rest/v1/site_settings' && req.headers.apikey === 'local-service-fixture')
    return send(200, { private: {} });
  // Testimonials use the in-memory fixture, never production data or the proposed migration.
  if (path === '/rest/v1/testimonials' && req.method === 'GET' && !authorized(req)) {
    const rows = (records.get('testimonials') ?? []).filter(
      (row) => row.status === 'published' && row.permission_confirmed === true,
    );
    return send(200, rows);
  }
  if (
    path.startsWith('/rest/v1/public_') ||
    (/\/(catalog_items|portfolio_projects|services|social_posts|faqs)$/.test(path) &&
      !req.headers.authorization?.includes('.'))
  )
    return send(200, []);
  const testimonialDelete =
    path === '/rest/v1/testimonials' &&
    req.method === 'DELETE' &&
    req.headers.apikey === 'local-service-fixture';
  if (!authorized(req) && !testimonialDelete) return send(401, { message: 'Sign in required' });
  if (path === '/rest/v1/profiles')
    return send(200, { id: user.id, role: 'owner', display_name: 'Local Fixture' });
  if (path === '/rest/v1/rpc/studio_overview')
    return send(200, {
      active_clients: 0,
      pending_inquiries: 0,
      monthly_sales: [],
      upcoming_events: [],
      recent_inquiries: [],
    });
  if (path.startsWith('/rest/v1/rpc/')) return send(200, []);
  const table = path.split('/').at(-1);
  const rows = records.get(table) ?? [];
  const id = url.searchParams.get('id')?.replace(/^eq\./, '');
  if (req.method === 'DELETE' && table === 'testimonials') {
    const row = rows.find((r) => r.id === id);
    if (!row) return send(404, {});
    records.set(
      table,
      rows.filter((r) => r.id !== id),
    );
    return send(200, { id: row.id });
  }
  if (req.method === 'POST') {
    const row = { ...input, id: randomUUID(), created_at: new Date().toISOString() };
    records.set(table, [...rows, row]);
    return send(201, row);
  }
  if (req.method === 'PATCH') {
    const row = rows.find((r) => r.id === id);
    if (!row) return send(404, {});
    Object.assign(row, input);
    return send(200, row);
  }
  return send(200, id ? rows.filter((r) => r.id === id) : rows, {
    'Content-Range': `0-${Math.max(0, rows.length - 1)}/${rows.length}`,
  });
}).listen(port, '127.0.0.1', () => console.log(`Isolated Studio fixture listening on ${port}`));
