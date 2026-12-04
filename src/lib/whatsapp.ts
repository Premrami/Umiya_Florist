/** Public business contacts only. No provider credentials or API requests are involved. */
export const BUSINESS_PHONE_LINK = 'tel:+919624134939';
export const WHATSAPP_NUMBER = '919624134939';
export const DEFAULT_WHATSAPP_MESSAGE =
  'Hello Umiya Florist! I am interested in flower decoration for my upcoming event. Please share more details.';

const decorationNames: Record<string, string> = {
  Weddings: 'Wedding Decoration',
  Engagements: 'Engagement Decoration',
  Birthdays: 'Birthday Decoration',
  Anniversaries: 'Anniversary Decoration',
  'Corporate Events': 'Corporate Event Decoration',
  'Religious Ceremonies': 'Traditional Decoration',
  'Home Decorations': 'Home Decoration',
  'Artificial Flowers': 'Artificial Flower Decoration',
  'Balloon Decorations': 'Balloon Decoration',
  'Custom Events': 'Custom Event Decoration',
};

export function whatsappMessage(occasion?: string) {
  if (!occasion?.trim()) return DEFAULT_WHATSAPP_MESSAGE;
  const service = decorationNames[occasion] || occasion.trim();
  return `Hello Umiya Florist! I am interested in ${service} for my upcoming event. Please share more details.`;
}

export function whatsappUrl(occasion?: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage(occasion))}`;
}
