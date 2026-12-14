import { publicSiteOrigin } from './public-origin.mjs';
import { WHATSAPP_NUMBER } from './whatsapp';

/** Only stable public photographs may leave the gallery as enquiry references. */
export function publicGalleryPhotoUrl(source: string): string | undefined {
  try {
    const base = publicSiteOrigin();
    if (source.startsWith('/') && !/^\/images\/[a-zA-Z0-9_./-]+$/.test(source)) return;
    const url = new URL(source, base);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return;
    if (source.startsWith('/')) {
      if (!base || url.origin !== base || !url.pathname.startsWith('/images/')) return;
    } else if (
      !url.hostname.endsWith('.supabase.co') ||
      !url.pathname.startsWith('/storage/v1/object/public/') ||
      !url.pathname.slice('/storage/v1/object/public/'.length).includes('/')
    )
      return;
    return url.href;
  } catch {
    return;
  }
}

export function galleryEnquiry(occasion: string, source: string, title: string) {
  const reference = publicGalleryPhotoUrl(source);
  if (!reference) return;
  const text = `Hi Umiya Florist,\n\nI'm interested in this design from your ${occasion} gallery. Could you please share the pricing and further details?\n\nSelected design: ${title}\n\nReference: ${reference}`;
  return {
    reference,
    text,
    href: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`,
  };
}
