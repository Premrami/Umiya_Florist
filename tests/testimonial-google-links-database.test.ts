import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { googleReviewUrl } from '../src/lib/testimonials';

let db: PGlite;
const oldSource = 'https://www.google.com/maps?cid=11636150781021744443';
const migrations = 'supabase/migrations/';

async function insert(source: string | null, permission = true) {
  return db.query(
    `insert into public.testimonials(display_name, quote, review_source, source_url, status, permission_confirmed)
     values ('Local fixture', 'Not real customer feedback', 'google', $1, 'published', $2)`,
    [source, permission],
  );
}

beforeAll(async () => {
  db = new PGlite();
  // Use the original 001 table definition plus the actual metadata migrations.
  const core = await readFile(migrations + '001_core.sql', 'utf8');
  const table = core.match(/^create table testimonials\([^\n]+;$/m)?.[0];
  if (!table) throw new Error('Could not locate the baseline testimonials table');
  await db.exec(table);
  await db.exec(await readFile(migrations + '016_testimonial_details.sql', 'utf8'));
  await insert(oldSource);
  await db.exec(await readFile(migrations + '017_testimonial_google_share_links.sql', 'utf8'));
}, 30000);

afterAll(async () => {
  await db?.close();
});

describe('Google sharing reference migration', () => {
  it('preserves the pre-migration published record and its permission', async () => {
    const result = await db.query(
      'select source_url, status, permission_confirmed from public.testimonials where source_url = $1',
      [oldSource],
    );
    expect(result.rows).toEqual([
      { source_url: oldSource, status: 'published', permission_confirmed: true },
    ]);
  });

  it.each(['https://share.google/TestToken_123', 'https://maps.app.goo.gl/TestToken-123?g_st=ic'])(
    'accepts canonical sharing references: %s',
    async (value) => {
      const source = googleReviewUrl(value);
      expect(source).not.toBeNull();
      await expect(insert(source)).resolves.toBeDefined();
    },
  );

  it.each([
    null,
    'http://share.google/TestToken',
    'https://share.google.evil.test/TestToken',
    'https://maps.app.goo.gl.evil.test/TestToken',
    'https://user:password@share.google/TestToken',
    'https://maps.app.goo.gl:8443/TestToken',
    'https://share.google/',
    'https://maps.app.goo.gl/TestToken/extra',
    'https://share.google/Test%2FToken',
    'https://maps.app.goo.gl/TestToken?untrusted=1',
  ])('rejects invalid or noncanonical direct database references: %s', async (value) => {
    await expect(insert(value)).rejects.toThrow(/testimonials_google_reference/);
  });

  it('still prevents publication without permission', async () => {
    await expect(insert('https://share.google/TestToken', false)).rejects.toThrow();
  });
});
