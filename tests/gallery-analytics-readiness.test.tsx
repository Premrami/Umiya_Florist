// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement, StrictMode } from 'react';
import {
  AnalyticsRuntime,
  analyticsCategories,
  subscribeAnalyticsReady,
  trackGalleryView,
  browserAnalyticsAdapter,
  setAnalyticsRuntime,
  type AnalyticsAdapter,
} from '../src/lib/analytics';
import { OccasionGallery } from '../src/components/occasion-gallery';
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement('img', { src, alt }),
}));
afterEach(() => {
  cleanup();
  setAnalyticsRuntime(undefined);
  document.getElementById('umiya-ga4')?.remove();
});
function setup(
  saved: string | null = null,
  url = 'https://www.umiyaflorist.com/?decoration-gallery=Weddings',
) {
  const command = vi.fn();
  const load = vi.fn<AnalyticsAdapter['load']>();
  const runtime = new AnalyticsRuntime(
    { production: true, measurementId: 'G-1QBZ4YJLR1' },
    {
      url: () => url,
      readConsent: () => saved,
      saveConsent: vi.fn(),
      command,
      load,
      stop: vi.fn(),
      enable: vi.fn(),
      clearCookies: vi.fn(),
      reload: vi.fn(),
    },
  );
  const events = (name = 'gallery_view') =>
    command.mock.calls.filter((c) => c[0] === 'event' && c[1] === name);
  const start = () =>
    act(() => {
      setAnalyticsRuntime(runtime);
      runtime.restore();
      runtime.page();
    });
  const ready = () =>
    act(() => {
      load.mock.calls[0][2]();
    });
  const open = () =>
    render(
      <StrictMode>
        <OccasionGallery
          occasion="Weddings"
          photos={['/one.jpg', '/two.jpg']}
          descriptions={['Private caption', 'Private caption 2']}
        />
      </StrictMode>,
    );
  return { runtime, load, events, start, ready, open };
}
it('records a direct gallery once when mounted before the restored runtime and SDK', () => {
  const s = setup('accepted');
  s.open();
  s.start();
  expect(s.events()).toHaveLength(0);
  s.ready();
  s.ready();
  act(() => {
    s.runtime.page();
    s.runtime.page();
  });
  expect(s.events()).toHaveLength(1);
  expect(s.events('page_view')).toHaveLength(1);
  expect(s.events()[0][2]).toEqual({
    decoration_category: 'Weddings',
    page_location: 'https://www.umiyaflorist.com/',
    page_title: 'Umiya Florist | Wedding & Event Flower Decoration',
    page_referrer: '',
    send_to: 'G-1QBZ4YJLR1',
  });
});
it('records the currently open gallery after acceptance and SDK readiness, without replaying photo views', () => {
  const s = setup();
  s.start();
  s.open();
  fireEvent.click(screen.getByRole('button', { name: 'Open weddings photo 1' }));
  expect(s.load).not.toHaveBeenCalled();
  act(() => s.runtime.choose('accepted'));
  expect(s.events()).toHaveLength(0);
  s.ready();
  expect(s.events()).toHaveLength(1);
  expect(s.events('gallery_photo_view')).toHaveLength(0);
});
it('does not replay a gallery closed before consent', () => {
  const s = setup();
  s.start();
  const view = s.open();
  view.unmount();
  act(() => s.runtime.choose('accepted'));
  s.ready();
  expect(s.events()).toHaveLength(0);
});
it('does not replay a gallery closed while the SDK was downloading', () => {
  const s = setup('accepted');
  s.start();
  const view = s.open();
  view.unmount();
  s.ready();
  expect(s.events()).toHaveLength(0);
});
it('preserves normal openings, ignores photo navigation, and counts closing/reopening separately', () => {
  const s = setup('accepted');
  s.start();
  s.ready();
  const view = s.open();
  fireEvent.click(screen.getByRole('button', { name: 'Open weddings photo 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next occasion photo' }));
  fireEvent.click(screen.getByRole('button', { name: 'Previous occasion photo' }));
  expect(s.events()).toHaveLength(1);
  expect(s.events('gallery_photo_view')).toHaveLength(3);
  view.unmount();
  s.open();
  expect(s.events()).toHaveLength(2);
});
it('never emits after declining or withdrawing consent, even with a late SDK callback', () => {
  const s = setup();
  s.start();
  s.open();
  act(() => s.runtime.choose('declined'));
  expect(s.load).not.toHaveBeenCalled();
  act(() => s.runtime.choose('accepted'));
  act(() => s.runtime.choose('declined'));
  s.ready();
  expect(s.events()).toHaveLength(0);
});
it('does not emit when the SDK fails', () => {
  const s = setup('accepted');
  s.start();
  s.open();
  act(() => s.load.mock.calls[0][1]());
  s.ready();
  expect(s.events()).toHaveLength(0);
});
it.each(['/admin', '/login', '/auth/confirm', '/api/public/inquiries'])('excludes %s', (path) => {
  const s = setup('accepted', 'https://www.umiyaflorist.com' + path);
  s.open();
  s.start();
  expect(s.load).not.toHaveBeenCalled();
  expect(s.events()).toHaveLength(0);
});
it('connects SDK readiness to the single browser loader onload callback', () => {
  const adapter = browserAnalyticsAdapter(),
    ready = vi.fn(),
    failed = vi.fn();
  adapter.load('G-1QBZ4YJLR1', failed, ready);
  adapter.load('G-1QBZ4YJLR1', failed, ready);
  expect(document.querySelectorAll('#umiya-ga4')).toHaveLength(1);
  expect(ready).not.toHaveBeenCalled();
  document.getElementById('umiya-ga4')!.dispatchEvent(new Event('load'));
  expect(ready).toHaveBeenCalledTimes(1);
  expect(failed).not.toHaveBeenCalled();
});

it.each(analyticsCategories)('records only the safe category for %s', (category) => {
  const s = setup('accepted');
  s.start();
  s.ready();
  expect(trackGalleryView(category)).toBe(true);
  expect(s.events()[0][2]).toMatchObject({ decoration_category: category });
});
it('drops invalid categories and localhost views without loading Google', () => {
  const s = setup('accepted');
  s.start();
  s.ready();
  expect(trackGalleryView('Private caption https://example.com/photo')).toBe(false);
  expect(s.events()).toHaveLength(0);
  setAnalyticsRuntime(undefined);
  const local = setup('accepted', 'http://localhost:3000/?decoration-gallery=Weddings');
  local.open();
  local.start();
  expect(local.load).not.toHaveBeenCalled();
  expect(local.events()).toHaveLength(0);
});
it('does not replay unsubscribed views when consent is later accepted', () => {
  const s = setup();
  s.start();
  const listener = vi.fn(() => trackGalleryView('Weddings'));
  const unsubscribe = subscribeAnalyticsReady(listener);
  unsubscribe();
  act(() => s.runtime.choose('accepted'));
  s.ready();
  expect(listener).toHaveBeenCalledTimes(1);
  expect(s.events()).toHaveLength(0);
});
