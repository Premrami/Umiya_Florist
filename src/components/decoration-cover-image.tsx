'use client';
import Image from 'next/image';
import { useState } from 'react';
import assets from '@/lib/decoration-cover-assets.json';
type Variant = { width: number; src: string; bytes: number };
type Cover = { width: number; height: number; avif: Variant[]; webp: Variant[] };
const covers: Record<string, Cover> = assets;
const sizes =
  '(max-width: 700px) calc(100vw - 32px), (max-width: 1050px) calc((100vw - 64px) / 2), (max-width: 1600px) calc((100vw - 112px) / 3), 496px';
export function DecorationCoverImage({
  src,
  alt,
  onError,
}: {
  src: string;
  alt: string;
  onError: () => void;
}) {
  const [fallback, setFallback] = useState(false);
  const cover = covers[src];
  if (!cover || fallback)
    return (
      <Image
        className="decoration-card-image"
        fill
        src={src}
        alt={alt}
        sizes={sizes}
        loading="lazy"
        quality={100}
        onError={onError}
      />
    );
  const srcSet = (variants: Variant[]) => variants.map((v) => `${v.src} ${v.width}w`).join(', ');
  return (
    <picture className="decoration-cover-picture">
      <source type="image/avif" srcSet={srcSet(cover.avif)} sizes={sizes} />
      {/* Pre-encoded, content-hashed responsive assets avoid server transforms and double compression. */}
      <img
        className="decoration-card-image"
        src={cover.webp[cover.webp.length - 1].src}
        srcSet={srcSet(cover.webp)}
        sizes={sizes}
        width={cover.width}
        height={cover.height}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFallback(true)}
      />
    </picture>
  );
}
