import type { Testimonial } from './testimonials';
export const photos = {
  hero: '/images/hero.jpg',
  about: '/images/about-event-table-high-res.webp',
  roses: '/images/roses.jpg',
  bouquet: '/images/bouquet.jpg',
  petals: '/images/petals.jpg',
  wedding: '/images/wedding.jpg',
  weddingBanner: '/images/wedding-mandap.png',
  weddingCard: '/images/wedding-mandap-card-portrait.png',
  engagementBanner: '/images/engagement-banner.png',
  engagementCard: '/images/engagement-card-portrait.png',
  birthdayBanner: '/images/birthday-banner-wide.png',
  birthdayCard: '/images/birthday-card-portrait.png',
  anniversaryBanner: '/images/anniversary-banner.png',
  anniversaryCard: '/images/anniversary-card-portrait.png',
  corporateBanner: '/images/corporate-banner.png',
  corporateCard: '/images/corporate-card-portrait.png',
  homeBanner: '/images/home-decoration-banner.png',
  homeCard: '/images/home-decoration-card-portrait.png',
  artificialBanner: '/images/artificial-flowers-banner.png',
  artificialCard: '/images/artificial-flowers-card-portrait.png',
  balloonBanner: '/images/balloon-decoration-banner.png',
  balloonCard: '/images/balloon-decoration-card-portrait.png',
  customEventsCard: '/images/custom-events-card-portrait.png',
};
export type CatalogItem = {
  id: string;
  name: string;
  category: string;
  description: string;
  image_url: string;
  price: number | null;
  status: string;
};
export const referenceCatalog: CatalogItem[] = [
  {
    id: 'ref-1',
    name: 'The velvet rose',
    category: 'Rose Bouquets',
    description: 'Deep red roses, gathered with an effortless touch.',
    image_url: photos.roses,
    price: null,
    status: 'published',
  },
  {
    id: 'ref-2',
    name: 'A little tenderness',
    category: 'Mixed Flower Bouquets',
    description: 'Soft seasonal blooms, for thoughtful moments.',
    image_url: photos.bouquet,
    price: null,
    status: 'published',
  },
  {
    id: 'ref-3',
    name: 'Wildly yours',
    category: 'Seasonal Flowers',
    description: 'An expressive gathering of seasonal stems.',
    image_url: photos.petals,
    price: null,
    status: 'published',
  },
];
export type PublicContent = {
  preview: boolean;
  previewLabel?: string;
  catalog: CatalogItem[];
  sections: Record<string, Record<string, string>>;
  settings: Record<string, string>;
  portfolio: Record<string, string>[];
  testimonials: Testimonial[];
  services: Record<string, string>[];
  social: Record<string, string>[];
  faqs: Record<string, string>[];
};
