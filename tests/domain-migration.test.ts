import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { assertProductionOrigin } from '../scripts/production-origin.mjs';
import { sameOrigin } from '../src/lib/origin';
import { publicPageMetadata, businessStructuredData } from '../src/lib/seo';
import sitemap from '../src/app/sitemap';
import robots from '../src/app/robots';
import { occasionGalleryHref } from '../src/lib/occasions';
const production = 'https://www.umiyaflorist.com';
afterEach(() => vi.unstubAllEnvs());
describe('domain migration', () => {
  it('blocks stale production environment overrides without affecting development/previews', () => {
    const env = {
      NODE_ENV: 'production',
      NEXT_PUBLIC_APP_URL: production,
      ENFORCE_CANONICAL_HOST: 'true',
    };
    expect(() => assertProductionOrigin(env)).not.toThrow();
    for (const url of [
      'https://umiyaflorist.netlify.app',
      'http://127.0.0.1:3000',
      production + '/',
      '',
    ])
      expect(() => assertProductionOrigin({ ...env, NEXT_PUBLIC_APP_URL: url })).toThrow(
        'configuration mismatch',
      );
    expect(() => assertProductionOrigin({ ...env, ENFORCE_CANONICAL_HOST: 'false' })).toThrow();
    expect(() => assertProductionOrigin({ NODE_ENV: 'development' })).not.toThrow();
    for (const CONTEXT of ['deploy-preview', 'branch-deploy', 'dev'])
      expect(() => assertProductionOrigin({ NODE_ENV: 'production', CONTEXT })).not.toThrow();
  });
  it('keeps SEO, sharing images, schema and discovery files on the same origin', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', production);
    const metadata = publicPageMetadata('Preserved title', 'Preserved description');
    expect(new URL(String(metadata.metadataBase)).origin).toBe(production);
    expect(metadata.alternates?.canonical).toBe(production + '/');
    expect(metadata.openGraph).toMatchObject({
      url: production + '/',
      images: [{ url: production + '/images/social-card.png' }],
    });
    expect(metadata.twitter).toMatchObject({ images: [production + '/images/social-card.png'] });
    expect(JSON.stringify(businessStructuredData({}))).not.toContain('netlify.app');
    expect(sitemap().map((entry) => entry.url)).toEqual([
      production + '/',
      production + '/privacy',
    ]);
    expect(robots().sitemap).toBe(production + '/sitemap.xml');
    expect(occasionGalleryHref('Weddings')).toBe('/?decoration-gallery=Weddings#decorations');
  });
  it('accepts new-domain forms and rejects old or unrelated origins while preserving localhost', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', production);
    for (const origin of [production, 'https://umiyaflorist.netlify.app', 'https://evil.example'])
      expect(
        sameOrigin(new Request(production + '/api/public/inquiries', { headers: { origin } })),
      ).toBe(origin === production);
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://127.0.0.1:3000');
    expect(
      sameOrigin(
        new Request('http://127.0.0.1:3000/api/auth', {
          headers: { origin: 'http://127.0.0.1:3000' },
        }),
      ),
    ).toBe(true);
  });
  it('only redirects the exact apex hostname and skips previews', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', production);
    vi.stubEnv('ENFORCE_CANONICAL_HOST', 'true');
    vi.stubEnv('CONTEXT', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    const redirects = await nextConfig.redirects!();
    expect(redirects).toHaveLength(1);
    const rule = redirects[0];
    expect(rule).toMatchObject({
      source: '/:path*',
      destination: production + '/:path*',
      statusCode: 301,
    });
    const match = rule.has![0];
    const host = new RegExp('^' + match.value + '$');
    expect(host.test('umiyaflorist.com')).toBe(true);
    for (const value of [
      'www.umiyaflorist.com',
      'localhost',
      'preview--umiya.netlify.app',
      'blog.umiyaflorist.com',
      'umiyafloristXcom',
    ])
      expect(host.test(value)).toBe(false);
    vi.stubEnv('CONTEXT', 'deploy-preview');
    expect(await nextConfig.redirects!()).toEqual([]);
  });
  it('defines forced Netlify 301s for only the legacy hostname without an application rewrite', () => {
    const config = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
    const blocks = config.split('[[redirects]]').slice(1);
    expect(blocks).toHaveLength(2);
    for (const [index, block] of blocks.entries()) {
      expect(block).toContain(
        `from = "${index === 0 ? 'https' : 'http'}://umiyaflorist.netlify.app/*"`,
      );
      expect(block).toContain(`to = "${production}/:splat"`);
      expect(block).toContain('status = 301');
      expect(block).toContain('force = true');
    }
    expect(config).not.toContain('/index.html');
  });
});
