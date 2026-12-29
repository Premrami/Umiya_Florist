import { occasionPhotos, occasions } from './occasions';

export type GalleryPhotoDetails = { image_url: string; alt_text: string; caption: string };
// Factual descriptions of existing uploaded photographs, not replacement imagery.
const existingPhotos: Record<string, { alt_text: string; caption: string }> = {
  'a755e15a-94d8-43f7-a9f2-f454df9e59a1.jpg': {
    alt_text:
      'Jungle-themed first birthday backdrop with green and gold balloons, animal cut-outs and an illuminated number one.',
    caption: 'Green and gold balloons with jungle-themed decorations for a first birthday.',
  },
  '133c399a-a1c5-4525-a222-8794064e3826.jpg': {
    alt_text:
      'Blush pink birthday backdrop with rose-gold, white and pink balloons and a Happy Birthday sign.',
    caption: 'Blush pink birthday backdrop with rose-gold, white and pink balloons.',
  },
  '0079e581-f627-4692-a6e8-7725cef6c685.png': {
    alt_text:
      'White curved backdrops with pink, lavender and white balloons, floral arrangements and a white display pedestal.',
    caption: 'Pastel pink and lavender balloons, floral accents and a white backdrop.',
  },
};

const genericAltTexts = new Set(
  [...occasions, 'Event'].map((name) => `${name.toLowerCase()} decoration photograph`),
);
export function isGenericGalleryAlt(value?: string) {
  return !value?.trim() || genericAltTexts.has(value.trim().toLowerCase());
}

export function galleryPhotoCopy(url: string, description = '', occasion = 'Event') {
  const filename = url.split('?')[0].split('/').pop() || '';
  return (
    existingPhotos[filename] ?? {
      alt_text: `${occasion} decoration photograph`,
      caption: description,
    }
  );
}
export function occasionPhotoDetails(
  services: readonly Record<string, unknown>[],
  sections: Record<string, Record<string, string>>,
  occasion: string,
): GalleryPhotoDetails[] {
  const metadata = Object.entries(sections)
    .filter(([key]) => key.startsWith('gallery_photo_'))
    .map(([, value]) => value);
  return occasionPhotos(services, occasion).map((image_url) => {
    const row = services.find(
      (item) =>
        item.image_url === image_url && (item.status === undefined || item.status === 'published'),
    );
    const fallback = galleryPhotoCopy(
      image_url,
      typeof row?.description === 'string' ? row.description : '',
      occasion,
    );
    const saved = metadata.find((item) => item.image_url === image_url);
    const filename = image_url.split('?')[0].split('/').pop() || '';
    // Upgrade only generated placeholder copy for a photograph we have actually identified.
    // An administrator's custom alt text or caption still wins.
    const useKnownCopy =
      !!existingPhotos[filename] &&
      isGenericGalleryAlt(saved?.alt_text) &&
      !saved?.caption?.trim();
    return {
      image_url,
      alt_text: useKnownCopy ? fallback.alt_text : saved?.alt_text?.trim() || fallback.alt_text,
      caption:
        useKnownCopy || typeof saved?.caption !== 'string' ? fallback.caption : saved.caption,
    };
  });
}
export const clampZoom = (value: number) => Math.min(4, Math.max(1, value));
export function swipeDirection(dx: number, dy: number, zoom: number, pinched: boolean) {
  return !pinched && zoom === 1 && Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.3
    ? dx < 0
      ? 1
      : -1
    : 0;
}
export function retryGallerySource(src: string, attempt: number) {
  return attempt ? `${src}${src.includes('?') ? '&' : '?'}gallery_retry=${attempt}` : src;
}
