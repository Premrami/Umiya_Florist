import type { Metadata } from 'next';
import { introBootstrapScript } from '@/lib/intro-bootstrap';
import { homePageSeo, publicSiteOrigin } from '@/lib/seo';
import localFont from 'next/font/local';
import { WebVitals } from '@/components/web-vitals';
import { PublicContactControls } from '@/components/public-contact-controls';
import { Suspense } from 'react';
import './globals.css';
import './brand-theme.css';
import './luxury-theme.css';
import './studio-theme.css';
import './public-responsive.css';
import './gallery.css';
import './privacy-notice.css';
import './analytics-consent.css';
import { AnalyticsConsentBanner } from '@/components/analytics-consent';
const displayFont = localFont({
  src: [
    {
      path: '../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
      style: 'normal',
      weight: '100 1000',
    },
    {
      path: '../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-italic.woff2',
      style: 'italic',
      weight: '100 1000',
    },
  ],
  variable: '--font-dm-sans',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
const bodyFont = localFont({
  src: '../../node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2',
  variable: '--font-montserrat',
  display: 'swap',
  weight: '100 900',
});
export const metadata: Metadata = {
  ...homePageSeo,
  ...(publicSiteOrigin() ? { metadataBase: new URL(publicSiteOrigin()!) } : {}),
  icons: {
    icon: [
      ...[16, 32, 48].map((size, index) => ({
        url: `/icon${index + 1}.png?v=23b16896f855`,
        type: 'image/png',
        sizes: `${size}x${size}`,
        media: '(prefers-color-scheme: light)',
      })),
      {
        url: '/icon.svg?v=23b16896f855',
        type: 'image/svg+xml',
        sizes: 'any',
        media: '(prefers-color-scheme: light)',
      },
      ...[16, 32, 48].map((size) => ({
        url: `/favicon-dark-${size}.png?v=c36ba78abb20`,
        type: 'image/png',
        sizes: `${size}x${size}`,
        media: '(prefers-color-scheme: dark)',
      })),
      {
        url: '/favicon-dark.svg?v=c36ba78abb20',
        type: 'image/svg+xml',
        sizes: 'any',
        media: '(prefers-color-scheme: dark)',
      },
    ],
    apple: [{ url: '/apple-icon.png?v=5faa92223997', sizes: '180x180', type: 'image/png' }],
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${bodyFont.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Native parser-time fail-open/session check: deliberately independent of Next.js chunks. */}
        <script
          id="umiya-intro-bootstrap"
          dangerouslySetInnerHTML={{ __html: introBootstrapScript }}
        />
      </head>
      <body>
        <svg
          width="0"
          height="0"
          aria-hidden="true"
          focusable="false"
          style={{ position: 'absolute' }}
        >
          <defs>
            <filter id="brand-charcoal-logo" colorInterpolationFilters="sRGB">
              <feFlood floodColor="var(--brand-charcoal)" result="ink" />
              <feComposite in="ink" in2="SourceAlpha" operator="in" />
            </filter>
          </defs>
        </svg>
        {children}
        <Suspense fallback={null}>
          <PublicContactControls />
          <AnalyticsConsentBanner
            production={process.env.ANALYTICS_PRODUCTION === 'true'}
            measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || ''}
          />
        </Suspense>
        {process.env.NEXT_PUBLIC_ENABLE_WEB_VITALS === 'true' && <WebVitals />}
      </body>
    </html>
  );
}
