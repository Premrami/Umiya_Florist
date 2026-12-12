'use client';
import Image from 'next/image';
import { useState, type CSSProperties } from 'react';
import { LoaderCircle, RotateCcw } from 'lucide-react';
import { retryGallerySource } from '@/lib/gallery-photo-details';

export function GalleryPhoto({
  src,
  alt,
  thumbnail = false,
  label,
  onOpen,
  transform,
}: {
  src: string;
  alt: string;
  thumbnail?: boolean;
  label?: string;
  onOpen?: () => void;
  transform?: CSSProperties;
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setState('loading');
    setAttempt((previous) => Math.max(Date.now(), previous + 1));
  };
  const image = (
    <>
      <Image
        key={attempt}
        className="gallery-photo-image"
        src={retryGallerySource(src, attempt)}
        width={thumbnail ? 650 : 1400}
        height={thumbnail ? 800 : 1100}
        alt={alt}
        sizes={thumbnail ? '(max-width:600px) 42vw, 330px' : '(max-width:600px) 90vw, 1000px'}
        loading={thumbnail ? 'lazy' : 'eager'}
        draggable={false}
        style={{ ...transform, opacity: state === 'ready' ? 1 : 0 }}
        onLoad={() => setState('ready')}
        onError={() => setState('error')}
      />
      {state === 'loading' && (
        <span className="gallery-photo-loading" role="progressbar" aria-label="Loading photograph">
          <LoaderCircle size={22} aria-hidden="true" />
          <span className="sr-only">Loading photograph</span>
        </span>
      )}
      {state === 'error' && (
        <span className="gallery-photo-error" role="alert">
          <span>Photograph could not be loaded.</span>
          {thumbnail && <span>Tap to retry</span>}
        </span>
      )}
    </>
  );
  return thumbnail ? (
    <button
      className="gallery-thumbnail"
      type="button"
      aria-label={state === 'error' ? `Retry ${label?.toLowerCase()}` : label}
      onClick={state === 'error' ? retry : onOpen}
      aria-busy={state === 'loading'}
    >
      {image}
    </button>
  ) : (
    <div className="gallery-photo-surface" aria-busy={state === 'loading'}>
      {image}
      {state === 'error' && (
        <button className="gallery-retry" type="button" onClick={retry}>
          <RotateCcw size={16} /> Retry Photograph
        </button>
      )}
    </div>
  );
}
