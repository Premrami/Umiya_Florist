import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Website } from '../src/components/website';
import type { PublicContent } from '../src/lib/public-content';
const fixture: PublicContent = {
  preview: false,
  sections: {},
  settings: { name: 'Umiya Florist' },
  catalog: [],
  portfolio: [],
  testimonials: [],
  services: [],
  social: [],
  faqs: [],
};
vi.mock('../src/lib/content', () => ({ publicContent: async () => fixture }));
beforeEach(() => vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.umiyaflorist.com'));
afterEach(() => vi.unstubAllEnvs());
it('renders the notice on the server with shared chrome and home-section links, without homepage media or intro', async () => {
  const { default: PrivacyPage } = await import('../src/app/privacy/page');
  const html = renderToStaticMarkup(await PrivacyPage());
  expect(html).toContain('Privacy Notice');
  expect(html).toContain('Back to Home');
  expect(html.match(/<header\b/g)).toHaveLength(1);
  expect(html.match(/<footer>/g)).toHaveLength(1);
  expect(html).toContain('href="/#about"');
  expect(html).toContain('href="/#contact"');
  expect(html).toContain('href="mailto:umiyaflorist@gmail.com"');
  expect(html).toContain('href="tel:+919624134939"');
  expect(html).not.toContain('class="hero"');
  expect(html).not.toContain('hero.jpg');
  expect(html).not.toContain('home-entrance-shell');
  expect(html).not.toContain('brand-intro');
});
it('keeps the privacy link in the footer only on the homepage and the notice', async () => {
  const { default: PrivacyPage } = await import('../src/app/privacy/page');
  for (const html of [
    renderToStaticMarkup(<Website content={fixture} />),
    renderToStaticMarkup(await PrivacyPage()),
  ]) {
    expect(html.match(/href="\/privacy"/g)).toHaveLength(1);
    const [beforeFooter, footer] = html.split('<footer>');
    expect(beforeFooter).not.toContain('href="/privacy"');
    expect(footer).toContain('class="footer-privacy-link" href="/privacy">Privacy Notice');
  }
});
it('uses page-specific metadata and the central production origin', async () => {
  const { metadata } = await import('../src/app/privacy/page');
  expect(metadata.title).toBe('Privacy Notice | Umiya Florist');
  expect(metadata.alternates?.canonical).toBe('https://www.umiyaflorist.com/privacy');
  expect(metadata.openGraph).toMatchObject({ url: 'https://www.umiyaflorist.com/privacy' });
});
it('uses approved contact and retention wording, conditional providers, and no unfinished copy', async () => {
  const { default: PrivacyPage } = await import('../src/app/privacy/page');
  const html = renderToStaticMarkup(await PrivacyPage());
  for (const name of ['Netlify', 'Supabase', 'Razorpay', 'Resend', 'Twilio'])
    expect(html).toContain(name);
  expect(html).toContain('Where configured and enabled');
  expect(html).toContain('reasonably necessary');
  expect(html).not.toMatch(
    /launch draft|awaiting approval|\[.*approved.*\]|automatically deleted/i,
  );
  expect(html).toContain('https://www.whatsapp.com/legal/privacy-policy');
  expect(html).toContain('Google Analytics 4');
  expect(html).toContain('Cookie Preferences');
  expect(html).toContain('Analytics does not load or send requests before you accept');
});
