import { createHash } from 'node:crypto';
import type { authorize } from './auth';
export const galleryMetadataKey = (url: string) =>
  `gallery_photo_${createHash('sha256').update(url).digest('hex')}`;
export async function readGalleryMetadata(
  db: Awaited<ReturnType<typeof authorize>>['db'],
  urls: string[],
) {
  if (!urls.length) return [];
  const { data, error } = await db
    .from('site_sections')
    .select('key,draft,published')
    .in('key', [...new Set(urls)].map(galleryMetadataKey));
  if (error) throw error;
  return data ?? [];
}
