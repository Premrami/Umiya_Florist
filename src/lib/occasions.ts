import { approvedImageUrl } from './studio-media';
export const occasions = [
  'Weddings',
  'Engagements',
  'Birthdays',
  'Anniversaries',
  'Corporate Events',
  'Religious Ceremonies',
  'Home Decorations',
  'Artificial Flowers',
  'Balloon Decorations',
  'Custom Events',
] as const;

// Category copy is separate from the individual gallery-photo descriptions.
export const decorationServiceDescriptions: Record<
  Exclude<(typeof occasions)[number], 'Religious Ceremonies'>,
  string
> = {
  Weddings:
    'Timeless floral arrangements and elegant wedding settings, crafted for your most memorable day.',
  Engagements:
    'Romantic floral backdrops and elegant details to celebrate the beginning of forever.',
  Birthdays: 'Vibrant decorations and personalized themes that make every birthday truly special.',
  Anniversaries: 'Elegant floral settings that celebrate your journey of love and togetherness.',
  'Corporate Events':
    'Sophisticated floral arrangements that elevate professional gatherings and corporate celebrations.',
  'Home Decorations':
    'Bring warmth, elegance and natural floral beauty into your home for every occasion.',
  'Artificial Flowers':
    'Beautifully styled artificial floral arrangements that offer lasting charm and timeless elegance.',
  'Balloon Decorations':
    'Creative balloon arrangements and playful designs that bring joy to every celebration.',
  'Custom Events':
    'Bespoke floral decorations thoughtfully designed around your unique vision and occasion.',
};

const aliases: Record<string, string> = {
  wedding: 'weddings',
  engagement: 'engagements',
  birthday: 'birthdays',
  anniversary: 'anniversaries',
  'corporate event': 'corporate events',
  'religious ceremony': 'religious ceremonies',
  'home decoration': 'home decorations',
  'artificial flower': 'artificial flowers',
  'balloon decoration': 'balloon decorations',
  'custom event': 'custom events',
};
function normalized(name: unknown) {
  return (typeof name === 'string' ? name : '').trim().toLowerCase().replace(/\s+/g, ' ');
}
export function findOccasionService<T extends Record<string, unknown>>(
  services: readonly T[],
  occasion: string,
): T | undefined {
  const target = normalized(occasion);
  return (
    services.find((entry) => normalized(entry.name) === target) ??
    services.find(
      (entry) =>
        (aliases[normalized(entry.name)] ?? normalized(entry.name)) === (aliases[target] ?? target),
    )
  );
}

/** Gallery entries use existing occasion-photo records and inherit their publishing rules. */
export function occasionPhotos(services: readonly Record<string, unknown>[], occasion: string) {
  const key = (value: unknown) => aliases[normalized(value)] ?? normalized(value);
  return [
    ...new Set(
      services
        .filter(
          (entry) =>
            key(entry.name) === key(occasion) &&
            (entry.status === undefined || entry.status === 'published') &&
            typeof entry.image_url === 'string' &&
            approvedImageUrl(entry.image_url),
        )
        .map((entry) => entry.image_url as string),
    ),
  ];
}
export function occasionGalleryLabel(occasion: string) {
  const names: Record<string, string> = {
    Weddings: 'wedding',
    Engagements: 'engagement',
    Birthdays: 'birthday',
    Anniversaries: 'anniversary',
    'Corporate Events': 'corporate event',
    'Religious Ceremonies': 'religious ceremony',
    'Home Decorations': 'home decoration',
    'Artificial Flowers': 'artificial flower',
    'Balloon Decorations': 'balloon decoration',
    'Custom Events': 'custom event',
  };
  const name = (names[occasion] ?? occasion).replace(/\b\w/g, (letter) => letter.toUpperCase());
  return `View ${name} Gallery`;
}

/** Shareable gallery links retain the current on-page gallery experience. */
export function occasionGalleryHref(occasion: string) {
  return `/?decoration-gallery=${encodeURIComponent(occasion)}#decorations`;
}

/** Reserved CMS section for an occasion's independently selected front image. */
export function occasionCoverKey(occasion: string) {
  return 'occasion_' + normalized(occasion).replace(/ /g, '_');
}
