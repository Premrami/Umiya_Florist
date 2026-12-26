'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { subscribeAnalyticsReady, trackGalleryView, trackAnalytics } from '@/lib/analytics';
import { GalleryPhotoEnquiry } from './gallery-photo-enquiry';
import { GalleryPhoto } from './gallery-photo';
import { clampZoom, swipeDirection } from '@/lib/gallery-photo-details';

type Point = { x: number; y: number };
const origin = { x: 0, y: 0 };
export function OccasionGallery({
  occasion,
  photos,
  descriptions = [],
  altTexts = [],
}: {
  occasion: string;
  photos: string[];
  descriptions?: string[];
  altTexts?: string[];
}) {
  const viewed = useRef<string | null>(null);
  const opened = useRef<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [view, setView] = useState({ scale: 1, pan: origin });
  const [photoRatios, setPhotoRatios] = useState<Record<string, number>>({});
  const rememberDimensions = (src: string, width: number, height: number) => {
    const ratio = width / height;
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    setPhotoRatios((previous) =>
      previous[src] === ratio ? previous : { ...previous, [src]: ratio },
    );
  };
  const current = useRef(view);
  const backButton = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lastSelected = useRef<number | null>(null);
  const viewerOpen = useRef(false);
  const lastTap = useRef({ time: 0, x: 0, y: 0 });
  const lastPointerType = useRef('');
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef({
    start: origin,
    pan: origin,
    scale: 1,
    distance: 0,
    center: origin,
    pinched: false,
  });
  useEffect(() => {
    return subscribeAnalyticsReady(() => {
      if (opened.current !== occasion && trackGalleryView(occasion)) opened.current = occasion;
    });
  }, [occasion]);
  useEffect(() => {
    const key = selected === null ? null : `${occasion}:${selected}`;
    if (key !== null && viewed.current !== key)
      trackAnalytics('gallery_photo_view', { decoration_category: occasion });
    viewed.current = key;
  }, [occasion, selected]);
  const applyView = (scale: number, pan: Point = origin) => {
    scale = clampZoom(scale);
    const el = stage.current,
      img = el?.querySelector('img');
    const bounds = el?.getBoundingClientRect();
    let x = 0,
      y = 0;
    if (bounds && img?.naturalWidth && img.naturalHeight && scale > 1) {
      const fitted = Math.min(bounds.width / img.naturalWidth, bounds.height / img.naturalHeight);
      x = Math.max(0, (img.naturalWidth * fitted * scale - bounds.width) / 2);
      y = Math.max(0, (img.naturalHeight * fitted * scale - bounds.height) / 2);
    }
    current.current = {
      scale,
      pan: { x: Math.min(x, Math.max(-x, pan.x)), y: Math.min(y, Math.max(-y, pan.y)) },
    };
    setView(current.current);
  };
  const select = (index: number | null) => {
    applyView(1);
    pointers.current.clear();
    lastTap.current = { time: 0, x: 0, y: 0 };
    setSelected(index);
  };
  const move = (direction: number) => {
    if (selected !== null && photos.length > 1)
      select((selected + direction + photos.length) % photos.length);
  };
  useEffect(() => {
    if (selected !== null) {
      lastSelected.current = selected;
      if (!viewerOpen.current) backButton.current?.focus({ preventScroll: true });
      viewerOpen.current = true;
    } else if (lastSelected.current !== null) {
      grid.current
        ?.querySelectorAll('button')
        [lastSelected.current]?.focus({ preventScroll: true });
      viewerOpen.current = false;
    }
  }, [selected]);
  useEffect(() => {
    const rail = strip.current;
    const active = rail?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (!rail || !active) return;
    // Scroll the thumbnail strip only, never jump the dialog down to the selected photo.
    const bounds = rail.getBoundingClientRect();
    const thumbnail = active.getBoundingClientRect();
    if (thumbnail.left < bounds.left) rail.scrollLeft += thumbnail.left - bounds.left - 4;
    else if (thumbnail.right > bounds.right) rail.scrollLeft += thumbnail.right - bounds.right + 4;
  }, [selected]);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const previous = current.current;
      const scale = clampZoom(previous.scale * Math.exp(-event.deltaY * 0.01));
      const rect = element.getBoundingClientRect();
      const ratio = scale / previous.scale;
      applyView(scale, {
        x: previous.pan.x * ratio + (event.clientX - rect.left - rect.width / 2) * (1 - ratio),
        y: previous.pan.y * ratio + (event.clientY - rect.top - rect.height / 2) * (1 - ratio),
      });
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
    // The handler reads the current gesture state through refs; attach to each selected stage.
  }, [selected]);
  const measurePinch = () => {
    const [a, b] = [...pointers.current.values()];
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };
  return (
    <div
      className="occasion-gallery-content gallery-enhanced"
      data-analytics-category={occasion}
      onKeyDown={(event) => {
        if (selected === null || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          if (current.current.scale === 1) move(event.key === 'ArrowRight' ? 1 : -1);
          else
            applyView(current.current.scale, {
              ...current.current.pan,
              x: current.current.pan.x + (event.key === 'ArrowRight' ? -40 : 40),
            });
        }
        if (['+', '=', '-', '0'].includes(event.key)) {
          event.preventDefault();
          applyView(
            event.key === '0' ? 1 : current.current.scale + (event.key === '-' ? -0.5 : 0.5),
            current.current.pan,
          );
        }
      }}
    >
      <header className="gallery-heading">
        <span className="eyebrow">THE OCCASION EDIT</span>
        <h2>{occasion} gallery</h2>
      </header>
      {selected !== null && (
        <div className="gallery-toolbar">
          <button
            ref={backButton}
            className="occasion-back"
            type="button"
            onClick={() => select(null)}
          >
            <ArrowLeft size={16} /> Back to Gallery
          </button>
          <div className="gallery-zoom-controls" role="group" aria-label="Photograph zoom">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={view.scale <= 1}
              onClick={() => applyView(view.scale - 0.5, view.pan)}
            >
              <ZoomOut size={19} />
            </button>
            <span aria-label="Zoom level" aria-live="polite">
              {Math.round(view.scale * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={view.scale >= 4}
              onClick={() => applyView(view.scale + 0.5, view.pan)}
            >
              <ZoomIn size={19} />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              disabled={view.scale === 1}
              onClick={() => applyView(1)}
            >
              <RotateCcw size={17} />
            </button>
          </div>
        </div>
      )}
      <div className="gallery-body">
        {selected === null ? (
          <>
            <p className="gallery-introduction">
              {photos.length
                ? 'A closer look at the details. Select a photo to explore.'
                : "We're updating our portfolio for this occasion. To discuss your event, use the enquiry option on the decoration card."}
            </p>
            <div ref={grid} className="occasion-gallery-grid">
              {photos.map((src, index) => (
                <GalleryPhoto
                  key={src}
                  src={src}
                  alt={altTexts[index] || `${occasion} decoration photograph ${index + 1}`}
                  thumbnail
                  label={`Open ${occasion.toLowerCase()} photo ${index + 1}`}
                  onOpen={() => select(index)}
                  onDimensions={(width, height) => rememberDimensions(src, width, height)}
                />
              ))}
            </div>
          </>
        ) : (
          <div
            className="gallery-viewer-layout"
            style={{ '--gallery-photo-ratio': photoRatios[photos[selected]] || 1 } as CSSProperties}
          >
            <div className="gallery-viewer-enquiry">
              <h3 className="gallery-enquiry-title">Plan your {occasion.toLowerCase()}</h3>
              <GalleryPhotoEnquiry
                key={photos[selected]}
                occasion={occasion}
                source={photos[selected]}
                title={
                  descriptions[selected]?.trim() ||
                  altTexts[selected]?.trim() ||
                  `${occasion} design ${selected + 1}`
                }
              />
            </div>
            <div className="gallery-viewer-photo">
              <div
                ref={stage}
                className="occasion-gallery-full gallery-gesture-stage"
                aria-label="Photograph viewer"
                data-zoomed={view.scale > 1}
                onDoubleClick={() => {
                  if (lastPointerType.current !== 'touch') applyView(view.scale === 1 ? 2 : 1);
                }}
                onPointerDown={(event) => {
                  if ((event.target as Element).closest('button')) return;
                  lastPointerType.current = event.pointerType;
                  pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                  event.currentTarget.setPointerCapture?.(event.pointerId);
                  if (pointers.current.size === 1)
                    gesture.current = {
                      start: { x: event.clientX, y: event.clientY },
                      pan: current.current.pan,
                      scale: current.current.scale,
                      distance: 0,
                      center: origin,
                      pinched: false,
                    };
                  else if (pointers.current.size === 2) {
                    const pinch = measurePinch();
                    gesture.current = {
                      ...gesture.current,
                      pan: current.current.pan,
                      scale: current.current.scale,
                      ...pinch,
                      pinched: true,
                    };
                  }
                }}
                onPointerMove={(event) => {
                  if (!pointers.current.has(event.pointerId)) return;
                  pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                  const g = gesture.current;
                  if (pointers.current.size === 2 && g.distance > 0) {
                    const pinch = measurePinch(),
                      next = clampZoom((g.scale * pinch.distance) / g.distance),
                      ratio = next / g.scale,
                      rect = event.currentTarget.getBoundingClientRect();
                    applyView(next, {
                      x:
                        g.pan.x * ratio +
                        pinch.center.x -
                        rect.left -
                        rect.width / 2 -
                        (g.center.x - rect.left - rect.width / 2) * ratio,
                      y:
                        g.pan.y * ratio +
                        pinch.center.y -
                        rect.top -
                        rect.height / 2 -
                        (g.center.y - rect.top - rect.height / 2) * ratio,
                    });
                  } else if (g.scale > 1)
                    applyView(g.scale, {
                      x: g.pan.x + event.clientX - g.start.x,
                      y: g.pan.y + event.clientY - g.start.y,
                    });
                }}
                onPointerUp={(event) => {
                  if (!pointers.current.has(event.pointerId)) return;
                  const g = gesture.current;
                  pointers.current.delete(event.pointerId);
                  if (pointers.current.size === 0) {
                    const direction = swipeDirection(
                      event.clientX - g.start.x,
                      event.clientY - g.start.y,
                      g.scale,
                      g.pinched,
                    );
                    if (direction) move(direction);
                    else if (
                      event.pointerType === 'touch' &&
                      !g.pinched &&
                      Math.hypot(event.clientX - g.start.x, event.clientY - g.start.y) < 8
                    ) {
                      const now = Date.now(),
                        previous = lastTap.current;
                      if (
                        now - previous.time < 320 &&
                        Math.hypot(previous.x - event.clientX, previous.y - event.clientY) < 24
                      ) {
                        applyView(current.current.scale === 1 ? 2 : 1);
                        lastTap.current = { time: 0, x: 0, y: 0 };
                      } else lastTap.current = { time: now, x: event.clientX, y: event.clientY };
                    }
                  } else {
                    const point = [...pointers.current.values()][0];
                    gesture.current = {
                      ...g,
                      start: point,
                      pan: current.current.pan,
                      scale: current.current.scale,
                      pinched: true,
                    };
                  }
                }}
                onPointerCancel={() => pointers.current.clear()}
              >
                <GalleryPhoto
                  key={photos[selected]}
                  src={photos[selected]}
                  alt={altTexts[selected] || `${occasion} decoration photograph ${selected + 1}`}
                  onDimensions={(width, height) =>
                    rememberDimensions(photos[selected], width, height)
                  }
                  transform={{
                    transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.scale})`,
                  }}
                />
              </div>
              <p className="gallery-gesture-hint">
                Swipe to browse. Pinch or double-tap to zoom. Drag to explore a zoomed photo.
              </p>
            </div>
            <div className="gallery-viewer-details">
              <div className="gallery-photo-copy">
                <h3 className="gallery-photo-title">
                  {altTexts[selected]?.trim() || `${occasion} design ${selected + 1}`}
                </h3>
                {descriptions[selected]?.trim() &&
                  descriptions[selected].trim() !== altTexts[selected]?.trim() && (
                    <p className="occasion-photo-description">{descriptions[selected]}</p>
                  )}
              </div>
              <div className="gallery-footer" role="group" aria-label="Gallery actions">
                <div className="occasion-gallery-controls">
                  <button
                    type="button"
                    aria-label="Previous occasion photo"
                    disabled={photos.length < 2}
                    onClick={() => move(-1)}
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <span role="status" aria-live="polite">
                    Photo {selected + 1} of {photos.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next occasion photo"
                    disabled={photos.length < 2}
                    onClick={() => move(1)}
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>
                {photos.length > 1 && (
                  <div
                    ref={strip}
                    className="gallery-thumbnail-strip"
                    role="group"
                    aria-label="Choose a gallery photo"
                  >
                    {photos.map((src, index) => (
                      <GalleryPhoto
                        key={src}
                        src={src}
                        alt=""
                        thumbnail
                        compact
                        active={index === selected}
                        label={`View photo ${index + 1}: ${altTexts[index] || occasion}`}
                        onOpen={() => select(index)}
                        onDimensions={(width, height) => rememberDimensions(src, width, height)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
