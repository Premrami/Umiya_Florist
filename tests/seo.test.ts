import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { launchChecks } from '../src/lib/readiness';
import {
  businessStructuredData,
  homePageSeo,
  homePageSocialDescription,
  publicPageMetadata,
  publicSiteOrigin,
  serializeJsonLd,
} from '../src/lib/seo';
afterEach(() => vi.unstubAllEnvs());
describe('production SEO', () => {
  it('uses the requested wedding and event copy for search and social metadata', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.umiyaflorist.com/');
    const title = 'Umiya Florist | Wedding & Event Flower Decoration';
    const description =
      'Premium wedding, engagement, birthday and event flower decoration by Umiya Florist. Based in Ahmedabad. Get a customized quote for your celebration.';
    const metadata = publicPageMetadata(
      homePageSeo.title,
      homePageSeo.description,
      '/',
      homePageSocialDescription,
    );
    expect(metadata).toMatchObject({
      title,
      description,
      alternates: { canonical: 'https://www.umiyaflorist.com/' },
      openGraph: {
        title,
        description: homePageSocialDescription,
        siteName: 'Umiya Florist',
        url: 'https://www.umiyaflorist.com/',
      },
      twitter: { card: 'summary_large_image', title, description: homePageSocialDescription },
    });
  });
  it('never emits a canonical for local/private origins', () => {
    for (const value of [
      '',
      'http://127.0.0.1:3000',
      'https://localhost',
      'https://10.0.0.1',
      'https://192.168.1.2',
      'https://172.16.0.1',
      'https://[::1]',
      'https://user:password@example.com',
    ])
      expect(publicSiteOrigin(value)).toBeUndefined();
  });
  it('uses one configured HTTPS origin for canonical and share metadata', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://flowers.example.com/');
    const m = publicPageMetadata('Privacy', 'Privacy details', '/privacy');
    expect(m.alternates?.canonical).toBe('https://flowers.example.com/privacy');
    expect(m.openGraph).toMatchObject({ url: 'https://flowers.example.com/privacy' });
    expect(m.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(m.robots).toMatchObject({ index: true });
  });
  it.each(['https://www.umiyaflorist.com/', 'https://flowers.example.com/'])(
    'keeps one branded website node aligned with the configured canonical %s',
    (origin) => {
      vi.stubEnv('NEXT_PUBLIC_APP_URL', origin);
      const data = businessStructuredData({ name: 'Business display name' })!;
      const websites = data['@graph'].filter((node) => node['@type'] === 'WebSite');
      expect(websites).toHaveLength(1);
      expect(websites[0]).toMatchObject({
        '@id': origin + '#website',
        name: 'Umiya Florist',
        alternateName: 'Umiya Florist Ahmedabad',
        url: publicPageMetadata(homePageSeo.title, homePageSeo.description).alternates?.canonical,
        publisher: { '@id': origin + '#business' },
      });
    },
  );
  it('keeps local and deployment previews unindexed', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://127.0.0.1:3000');
    expect(publicPageMetadata('Home', 'Details').robots).toMatchObject({ index: false });
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://flowers.example.com');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(publicPageMetadata('Home', 'Details').robots).toMatchObject({ index: false });
  });
  it.each(['deploy-preview', 'branch-deploy', 'dev'])(
    'keeps Netlify %s metadata, headers and launch readiness unindexed',
    async (context) => {
      vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://flowers.example.com');
      vi.stubEnv('CONTEXT', context);
      expect(publicPageMetadata('Home', 'Details').robots).toMatchObject({ index: false });
      const headers = await nextConfig.headers!();
      expect(headers.find((rule) => rule.source === '/:path*')?.headers).toContainEqual({
        key: 'X-Robots-Tag',
        value: 'noindex, nofollow',
      });
      expect(
        launchChecks({}, { CONTEXT: context }).find((check) => check.id === 'preview')?.ready,
      ).toBe(false);
    },
  );
  it('allows indexing for the configured Netlify production site', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://flowers.example.com');
    vi.stubEnv('CONTEXT', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(publicPageMetadata('Home', 'Details').robots).toMatchObject({ index: true });
    const headers = await nextConfig.headers!();
    expect(
      headers
        .find((rule) => rule.source === '/:path*')
        ?.headers.some((header) => header.key === 'X-Robots-Tag'),
    ).toBe(false);
    expect(
      launchChecks({}, { CONTEXT: 'production' }).find((check) => check.id === 'preview')?.ready,
    ).toBe(true);
  });
  it('does not fabricate business contact or rich-result facts', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://flowers.example.com');
    const data = businessStructuredData({})!;
    expect(data['@graph'][0]).toMatchObject({ '@type': 'Organization', name: 'Umiya Florist' });
    expect(data['@graph'][0]).not.toHaveProperty('aggregateRating');
    expect(data['@graph'][0]).not.toHaveProperty('address');
    expect(
      businessStructuredData({ address: 'Owner verified address' })!['@graph'][0],
    ).toMatchObject({ '@type': 'Organization' });
  });
  it('escapes script-closing content while retaining valid JSON', () => {
    const original = { name: '</script><script>test</script>' };
    const out = serializeJsonLd(original);
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual(original);
  });
  it('emits a proper PostalAddress only for complete owner-provided address fields', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://flowers.example.com');
    const settings = {
      address_street: 'Test street',
      address_locality: 'Test city',
      address_region: 'Test state',
      address_postal_code: '12345',
      address_country: 'in',
    };
    expect(businessStructuredData(settings)!['@graph'][0]).toMatchObject({
      '@type': 'Florist',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Test street',
        addressLocality: 'Test city',
        addressRegion: 'Test state',
        postalCode: '12345',
        addressCountry: 'IN',
      },
    });
    expect(
      businessStructuredData({ ...settings, address_country: '' })!['@graph'][0]['@type'],
    ).toBe('Organization');
  });
});
