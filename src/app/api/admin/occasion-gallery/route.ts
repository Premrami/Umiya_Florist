import { z } from 'zod';
import { galleryPhotoCopy } from '@/lib/gallery-photo-details';
import { galleryMetadataKey, readGalleryMetadata } from '@/lib/gallery-metadata-storage';
import { approvedImageUrl } from '@/lib/studio-media';
import { authorize, apiError } from '@/lib/auth';
import { sameOrigin } from '@/lib/origin';
import { specs } from '@/lib/modules';
import { occasions, findOccasionService, occasionPhotos, occasionCoverKey } from '@/lib/occasions';
import { photos as referencePhotos } from '@/lib/public-content';
import { invalidatePublicContent } from '@/lib/public-cache';
import { readOccasionPhotos, preserveOccasionCover } from '@/lib/occasion-storage';
const batch = z
  .object({
    occasion: z.enum(occasions),
    placement: z.enum(['gallery', 'cover']).default('gallery'),
    description: z.string().trim().max(5000).default(''),
    status: z.enum(['draft', 'published']),
    photos: z.array(z.string().max(2000)).min(1).max(20),
    additional_occasions: z.array(z.enum(occasions)).max(9).default([]),
    photo_details: z
      .array(
        z.object({
          image_url: z.string().max(2000),
          alt_text: z.string().trim().min(1).max(500),
          caption: z.string().trim().max(1000),
        }),
      )
      .max(20)
      .default([]),
  })
  .refine(
    (input) => input.placement !== 'cover' || input.photos.length === 1,
    'Choose exactly one main section image',
  )
  .refine(
    (input) => input.photo_details.every((photo) => input.photos.includes(photo.image_url)),
    'Image details must belong to the selected photos',
  )
  .refine(
    (input) => input.placement !== 'cover' || input.additional_occasions.length === 0,
    'Main images belong to one occasion',
  );
export async function GET() {
  try {
    const { db } = await authorize('content');
    const { services, sections } = await readOccasionPhotos(db);
    const published = services.filter((row) => row.status === 'published');
    const metadata = await readGalleryMetadata(
      db,
      services.map((row) => row.image_url),
    );
    const urls = [...new Set(services.map((row) => row.image_url))].filter(approvedImageUrl);
    const photoDetails = urls.map((image_url) => {
      const record = services.find((row) => row.image_url === image_url)!;
      const saved = metadata.find((row) => row.key === galleryMetadataKey(image_url));
      const copy =
        saved?.draft ??
        saved?.published ??
        galleryPhotoCopy(image_url, record.description, record.name);
      return {
        image_url,
        alt_text:
          copy.alt_text || galleryPhotoCopy(image_url, record.description, record.name).alt_text,
        caption: typeof copy.caption === 'string' ? copy.caption : record.description,
        occasions: occasions.filter((occasion) =>
          services.some(
            (row) => row.image_url === image_url && findOccasionService([row], occasion),
          ),
        ),
      };
    });
    return Response.json({
      photos: photoDetails,
      data: occasions.map((occasion) => {
        const section = sections.find((row) => row.key === occasionCoverKey(occasion));
        const legacy = findOccasionService(published, occasion);
        return {
          occasion,
          cover_url: section?.published?.image_url || legacy?.image_url || referencePhotos.wedding,
          draft_cover_url: section?.draft?.image_url || '',
          gallery_count: occasionPhotos(published, occasion).length,
        };
      }),
    });
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) throw new Error('FORBIDDEN');
    const { db } = await authorize('content');
    const input = batch.parse(await req.json());
    // Use the same image allowlist as every other Studio photo field.
    const entries = [...new Set(input.photos)].map((image_url) =>
      specs.services.schema.parse({
        name: input.occasion,
        description:
          input.photo_details.find((photo) => photo.image_url === image_url)?.caption ||
          input.description ||
          input.occasion + ' floral decoration',
        image_url,
        status: input.status,
      }),
    );
    const { services, sections } = await readOccasionPhotos(db);
    const key = occasionCoverKey(input.occasion);
    if (input.placement === 'cover') {
      const draft = { image_url: input.photos[0], description: input.description };
      const { error } = await db.from('site_sections').upsert(
        {
          key,
          draft,
          ...(input.status === 'published'
            ? { published: draft, published_at: new Date().toISOString() }
            : {}),
        },
        { onConflict: 'key' },
      );
      if (error) throw error;
      invalidatePublicContent('cms');
      return Response.json({ count: 1, placement: 'cover' });
    }
    const categories = [...new Set([input.occasion, ...input.additional_occasions])];
    for (const category of categories)
      await preserveOccasionCover(db, category, services, sections);
    const newEntries = categories.flatMap((category) => {
      const name = findOccasionService(services, category)?.name ?? category;
      return entries
        .map((entry) => ({ ...entry, name }) as Record<string, unknown>)
        .filter(
          (entry) =>
            !services.some(
              (row) =>
                row.status === input.status &&
                row.image_url === entry.image_url &&
                findOccasionService([row], category),
            ),
        );
    });
    let count = 0;
    if (newEntries.length) {
      const { data, error } = await db.from('services').insert(newEntries).select('id');
      if (error) throw error;
      count = data?.length ?? 0;
      invalidatePublicContent('services');
    }
    if (input.photo_details.length) {
      const records = [
        ...new Map(input.photo_details.map((photo) => [photo.image_url, photo])).values(),
      ].map((photo) => ({
        key: galleryMetadataKey(photo.image_url),
        draft: photo,
        ...(input.status === 'published'
          ? { published: photo, published_at: new Date().toISOString() }
          : {}),
      }));
      const { error } = await db.from('site_sections').upsert(records, { onConflict: 'key' });
      if (error)
        return Response.json(
          {
            error:
              'Image details could not be saved. Please retry the same photo selection; existing uploads will be reused.',
          },
          { status: 503 },
        );
      invalidatePublicContent('cms');
    }
    return Response.json({ count, placement: 'gallery' });
  } catch (error) {
    return apiError(error);
  }
}
