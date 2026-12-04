'use client';

import { getImageProps } from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';

export const occasionBannerSizes = '(min-width: 1051px) 72vw, 100vw';

/** Keep the current occasion intact until the next responsive image is decoded. */
export function useOccasionSelection(covers: Record<string, string>) {
  const [service, setService] = useState('Weddings');
  const [imageError, setImageError] = useState('');
  const selection = useRef(0);
  const prepared = useRef(new Map<string, Promise<void>>());

  const prepare = useCallback((src: string) => {
    const key = `${src}:${window.innerWidth}:${window.devicePixelRatio}`;
    const cached = prepared.current.get(key);
    if (cached) return cached;
    const task = new Promise<void>((resolve, reject) => {
      const image = new window.Image();
      const { props } = getImageProps({ src, alt: '', fill: true, sizes: occasionBannerSizes });
      image.onload = () => {
        void image.decode().then(resolve, reject);
      };
      image.onerror = () => reject(new Error('Occasion image could not load'));
      image.fetchPriority = 'low';
      image.sizes = props.sizes || occasionBannerSizes;
      if (props.srcSet) image.srcset = props.srcSet;
      image.src = props.src;
    });
    prepared.current.set(key, task);
    void task.catch(() => prepared.current.delete(key));
    return task;
  }, []);

  const warm = useCallback(
    (occasion: string) => {
      if (covers[occasion]) void prepare(covers[occasion]).catch(() => {});
    },
    [covers, prepare],
  );

  const select = useCallback(
    async (occasion: string) => {
      const request = ++selection.current;
      setImageError('');
      if (occasion === service) return;
      try {
        await prepare(covers[occasion]);
        if (request === selection.current) setService(occasion);
      } catch {
        if (request === selection.current)
          setImageError('This photo could not load. Please select the occasion again to retry.');
      }
    },
    [covers, prepare, service],
  );

  useEffect(
    () => () => {
      selection.current++;
    },
    [],
  );

  useEffect(() => {
    const section = document.getElementById('decorations');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (!section || connection?.saveData) return;
    let stopped = false;
    let started = false;
    const sources = [...new Set(Object.values(covers))];
    let next = 0;
    const worker = async () => {
      while (!stopped && next < sources.length) {
        const src = sources[next++];
        await prepare(src).catch(() => {});
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (!started && entries.some((entry) => entry.isIntersecting)) {
          started = true;
          observer.disconnect();
          // Two low-priority downloads at a time, only near the decoration section.
          void worker();
          void worker();
        }
      },
      { rootMargin: '600px' },
    );
    observer.observe(section);
    return () => {
      stopped = true;
      observer.disconnect();
    };
  }, [covers, prepare]);

  return { service, select, warm, imageError };
}
