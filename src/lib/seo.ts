import type { Metadata } from 'next';
import { postalAddress } from './business-details';

import { isPreviewDeployment, publicSiteOrigin } from './public-origin.mjs';
export { publicSiteOrigin } from './public-origin.mjs';

const websiteIdentity = {
  name: 'Umiya Florist',
  alternateName: 'Umiya Florist Ahmedabad',
};

export const homePageSeo = {
  title: 'Umiya Florist | Wedding & Event Flower Decoration',
  description:
    'Premium wedding, engagement, birthday and event flower decoration by Umiya Florist. Based in Ahmedabad. Get a customized quote for your celebration.',
};
export const homePageSocialDescription =
  'Premium wedding, engagement and event flower decoration. Beautifully crafted for every celebration.';

export function publicPageMetadata(
  title: string,
  description: string,
  path = '/',
  socialDescription = description,
): Metadata {
  const origin = publicSiteOrigin();
  const url = origin ? new URL(path, origin).href : undefined;
  const image = origin
    ? {
        url: origin + '/images/social-card.png',
        width: 1200,
        height: 630,
        alt: 'Umiya Florist — Flowers for Every Occasion',
      }
    : undefined;
  return {
    title,
    description,
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    robots: { index: !!origin && !isPreviewDeployment(), follow: true },
    ...(url ? { alternates: { canonical: url } } : {}),
    openGraph: {
      title,
      description: socialDescription,
      type: 'website',
      siteName: websiteIdentity.name,
      ...(url ? { url } : {}),
      ...(image ? { images: [image] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: socialDescription,
      ...(image ? { images: [image.url] } : {}),
    },
  };
}
export function businessStructuredData(settings: Record<string, string>) {
  const origin = publicSiteOrigin();
  if (!origin) return undefined;
  const name = settings.name || 'Umiya Florist';
  const address = postalAddress(settings);
  const business = {
    '@type': address ? 'Florist' : 'Organization',
    '@id': origin + '/#business',
    name,
    url: origin,
    logo: origin + '/images/umiya-florist-logo.webp',
    ...(address ? { address } : {}),
    ...(settings.phone?.trim() ? { telephone: settings.phone.trim() } : {}),
    ...(settings.email?.trim() ? { email: settings.email.trim() } : {}),
    ...(settings.instagram?.startsWith('https://') ? { sameAs: [settings.instagram] } : {}),
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      business,
      {
        '@type': 'WebSite',
        '@id': origin + '/#website',
        url: new URL('/', origin).href,
        ...websiteIdentity,
        publisher: { '@id': origin + '/#business' },
      },
    ],
  };
}
export function serializeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
