import type { NextConfig } from 'next';
import { assertProductionOrigin } from './scripts/production-origin.mjs';
import { isPreviewDeployment, publicSiteOrigin } from './src/lib/public-origin.mjs';
assertProductionOrigin();
const analyticsProduction =
  process.env.NODE_ENV === 'production' &&
  process.env.CONTEXT === 'production' &&
  /^G-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '');
const config: NextConfig = {
  poweredByHeader: false,
  // Hosting detection is captured at build time; Netlify build-only variables need not exist in Functions.
  // This is a non-secret platform label, never a credential or user-supplied proxy header.
  env: {
    ANALYTICS_PRODUCTION: analyticsProduction ? 'true' : 'false',
    INQUIRY_TRUSTED_PROXY:
      process.env.NETLIFY === 'true' ? 'netlify' : process.env.VERCEL ? 'vercel' : 'none',
  },
  experimental: { agentUpgrade: 'security' },
  outputFileTracingIncludes: {
    '/api/admin/pdf': ['./public/fonts/**'],
    '/api/invoice/*': ['./public/fonts/**'],
  },
  images: {
    qualities: [75, 100],
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
  // TEMPORARY LOCAL OG PREVIEW: remove this method after review.
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') return [];
    const has = [{ type: 'host' as const, value: '(?:localhost|127[.]0[.]0[.]1)' }];
    return [
      { source: '/og-preview', destination: 'http://127.0.0.1:3110/', has },
      { source: '/og-preview/:path*', destination: 'http://127.0.0.1:3110/:path*', has },
    ];
  },
  async redirects() {
    const origin = publicSiteOrigin();
    if (!origin || isPreviewDeployment() || process.env.ENFORCE_CANONICAL_HOST !== 'true')
      return [];
    const host = new URL(origin).hostname;
    const alternate = host.startsWith('www.') ? host.slice(4) : 'www.' + host;
    return [
      {
        source: '/:path*',
        has: [{ type: 'host' as const, value: alternate.replace(/\./g, '\\.') }],
        destination: origin + '/:path*',
        statusCode: 301,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          ...(isPreviewDeployment() ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              "frame-ancestors 'none'",
              "form-action 'self'",
              "script-src 'self' 'unsafe-inline'" +
                (analyticsProduction ? ' https://www.googletagmanager.com' : '') +
                (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https://images.unsplash.com https://*.supabase.co" +
                (analyticsProduction
                  ? ' https://www.googletagmanager.com https://www.google-analytics.com https://region1.google-analytics.com'
                  : ''),
              "font-src 'self'",
              "connect-src 'self'" +
                (analyticsProduction
                  ? ' https://www.googletagmanager.com https://www.google-analytics.com https://region1.google-analytics.com'
                  : ''),
              "frame-src 'none'",
            ].join('; '),
          },
          ...(publicSiteOrigin() && process.env.NODE_ENV === 'production'
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]
            : []),

          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/images/decoration-covers/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      ...['/admin/:path*', '/login/:path*', '/auth/:path*', '/api/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      })),
    ];
  },
};
export default config;
