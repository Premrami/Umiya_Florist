'use client';

import { useEffect, useRef, useState } from 'react';
import { Flower2 } from 'lucide-react';

const services = [
  'BOUQUETS & BLOOMS',
  'WEDDINGS & CELEBRATIONS',
  'DAILY DEVOTION',
  'THOUGHTFULLY, ALWAYS',
];
const pixelsPerSecond = 32;

export function ServiceMarquee() {
  const [repetitions, setRepetitions] = useState(2);
  const windowRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = windowRef.current,
      group = groupRef.current,
      track = trackRef.current;
    if (!viewport || !group || !track) return;
    let active = true;
    const measure = () => {
      if (!active) return;
      const gap = parseFloat(getComputedStyle(group).columnGap) || 0;
      const baseWidth = Array.from(group.children)
        .slice(0, services.length)
        .reduce((width, item) => width + item.getBoundingClientRect().width + gap, 0);
      if (!baseWidth) return;
      const needed = Math.max(1, Math.ceil(viewport.clientWidth / baseWidth));
      setRepetitions(needed);
      track.style.setProperty('--marquee-duration', `${(baseWidth * needed) / pixelsPerSecond}s`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(group);
    measure();
    document.fonts.ready.then(measure);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);

  return (
    <div className="ribbon">
      <div
        ref={windowRef}
        className="ribbon-window"
        role="region"
        aria-label="Floral services"
        tabIndex={0}
        onKeyDown={(event) => {
          if (!matchMedia('(prefers-reduced-motion: reduce)').matches) return;
          const viewport = event.currentTarget;
          const positions: Record<string, number> = {
            Home: 0,
            End: viewport.scrollWidth,
            ArrowLeft: viewport.scrollLeft - 64,
            ArrowRight: viewport.scrollLeft + 64,
          };
          if (!(event.key in positions)) return;
          event.preventDefault();
          viewport.scrollTo({ left: positions[event.key], behavior: 'instant' });
        }}
      >
        <div ref={trackRef} className="ribbon-track">
          {[0, 1].map((copy) => (
            <div
              ref={copy === 0 ? groupRef : undefined}
              className="ribbon-group"
              key={copy}
              aria-hidden={copy === 1 ? true : undefined}
            >
              {Array.from({ length: repetitions }, (_, repeat) =>
                services.map((name) => (
                  <span key={`${repeat}-${name}`} aria-hidden={repeat > 0 ? true : undefined}>
                    {name}
                    <Flower2
                      className="ribbon-flower"
                      size={24}
                      strokeWidth={1.4}
                      aria-hidden="true"
                    />
                  </span>
                )),
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
