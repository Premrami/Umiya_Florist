// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
vi.mock('next/image', () => ({
  default: ({ src, alt, onLoad, onError, style }: any) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} onLoad={onLoad} onError={onError} style={style} />
  ),
}));
import { OccasionGallery } from '../src/components/occasion-gallery';
import { GalleryPhoto } from '../src/components/gallery-photo';
import { occasionPhotoDetails, retryGallerySource } from '../src/lib/gallery-photo-details';
import { StudioOccasionGallery } from '../src/components/studio-occasion-gallery';
beforeAll(() => {
  class Pointer extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? 'touch';
    }
  }
  Object.defineProperty(window, 'PointerEvent', { value: Pointer, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const enter = () => {
  render(
    <OccasionGallery
      occasion="Balloon Decorations"
      photos={[
        'https://example.supabase.co/storage/v1/object/public/promotional/a.jpg',
        'https://example.supabase.co/storage/v1/object/public/promotional/b.jpg',
      ]}
      altTexts={['Green and gold birthday balloons', 'Pink birthday balloons']}
      descriptions={['Jungle-themed first birthday.', 'Pink birthday backdrop.']}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open balloon decorations photo 1' }));
  return screen.getByLabelText('Photograph viewer');
};
it('keeps thumbnail grids and empty galleries free of enquiry actions and dividers', () => {
  const view = render(<OccasionGallery occasion="Custom Events" photos={[]} />);
  expect(screen.queryByRole('link', { name: /Enquire/ })).toBeNull();
  expect(screen.queryByRole('group', { name: 'Gallery actions' })).toBeNull();
  view.unmount();
  render(<OccasionGallery occasion="Weddings" photos={['/images/a.jpg']} />);
  expect(screen.queryByRole('group', { name: 'Gallery actions' })).toBeNull();
});
it('announces loading, offers a retry after failure and clears the error after successful decoding', () => {
  render(<GalleryPhoto src="/images/a.jpg" alt="Birthday balloons" />);
  const image = screen.getByAltText('Birthday balloons');
  expect(screen.getByRole('progressbar', { name: 'Loading photograph' })).toBeTruthy();
  fireEvent.error(image);
  expect(screen.getByRole('alert').textContent).toContain('could not be loaded');
  fireEvent.click(screen.getByRole('button', { name: 'Retry Photograph' }));
  expect(screen.getByAltText('Birthday balloons').getAttribute('src')).toContain('gallery_retry=');
  fireEvent.load(screen.getByAltText('Birthday balloons'));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('progressbar')).toBeNull();
});
it('retries thumbnail failures using the existing thumbnail button rather than nested controls', () => {
  const open = vi.fn();
  render(
    <GalleryPhoto
      src="/images/a.jpg"
      alt="Birthday balloons"
      thumbnail
      label="Open birthday photo 1"
      onOpen={open}
    />,
  );
  fireEvent.error(screen.getByAltText('Birthday balloons'));
  fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
  expect(open).not.toHaveBeenCalled();
  fireEvent.load(screen.getByAltText('Birthday balloons'));
  fireEvent.click(screen.getByRole('button', { name: 'Open birthday photo 1' }));
  expect(open).toHaveBeenCalledOnce();
});
it('uses descriptive photo metadata, preserves overrides and never includes drafts', () => {
  const image_url =
    'https://example.supabase.co/storage/v1/object/public/promotional/a755e15a-94d8-43f7-a9f2-f454df9e59a1.jpg';
  const services = [
    {
      name: 'Balloon Decorations',
      image_url,
      status: 'published',
      description: 'Old generic copy',
    },
    { name: 'Balloon Decorations', image_url: '/images/private.jpg', status: 'draft' },
  ];
  const photo = occasionPhotoDetails(services, {}, 'Balloon Decorations')[0];
  expect(photo.alt_text).toContain('Jungle-themed first birthday');
  expect(photo.caption).not.toContain('Old generic');
  const saved = occasionPhotoDetails(
    services,
    {
      gallery_photo_test: {
        image_url,
        alt_text: 'Owner-approved alt',
        caption: 'Owner-approved caption',
      },
    },
    'Balloon Decorations',
  );
  expect(saved).toEqual([
    { image_url, alt_text: 'Owner-approved alt', caption: 'Owner-approved caption' },
  ]);
  expect(retryGallerySource(image_url + '?v=1', 2)).toContain('?v=1&gallery_retry=2');
});
it('fills a known photograph’s placeholder caption without replacing custom metadata', () => {
  const image_url =
    'https://example.supabase.co/storage/v1/object/public/promotional/0079e581-f627-4692-a6e8-7725cef6c685.png';
  const services = [{ name: 'Balloon Decorations', image_url, status: 'published' }];
  const placeholder = {
    image_url,
    alt_text: 'Birthdays decoration photograph',
    caption: '',
  };
  expect(
    occasionPhotoDetails(services, { gallery_photo_test: placeholder }, 'Balloon Decorations')[0]
      .caption,
  ).toBe('Pastel pink and lavender balloons, floral accents and a white backdrop.');
  const custom = { ...placeholder, alt_text: 'Owner-defined photo', caption: 'Owner caption' };
  expect(
    occasionPhotoDetails(services, { gallery_photo_test: custom }, 'Balloon Decorations'),
  ).toEqual([custom]);
});

it('supports horizontal swipe, rejects vertical drags, and does not navigate while zoomed', () => {
  const viewer = enter();
  fireEvent.pointerDown(viewer, { pointerId: 1, pointerType: 'touch', clientX: 250, clientY: 100 });
  fireEvent.pointerUp(viewer, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 110 });
  expect(screen.getByRole('status').textContent).toContain('2 of 2');
  expect(
    decodeURIComponent(screen.getByRole('link', { name: /Enquire about/ }).getAttribute('href')!),
  ).toContain('Reference: https://example.supabase.co/storage/v1/object/public/promotional/b.jpg');
  fireEvent.pointerDown(viewer, { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 100 });
  fireEvent.pointerUp(viewer, { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 250 });
  expect(screen.getByRole('status').textContent).toContain('2 of 2');
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
  fireEvent.pointerDown(viewer, { pointerId: 3, pointerType: 'touch', clientX: 250, clientY: 100 });
  fireEvent.pointerUp(viewer, { pointerId: 3, pointerType: 'touch', clientX: 50, clientY: 100 });
  expect(screen.getByRole('status').textContent).toContain('2 of 2');
});
it('supports pinch zoom without accidentally changing the photo and resets zoom for the next image', () => {
  const viewer = enter();
  fireEvent.pointerDown(viewer, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
  fireEvent.pointerDown(viewer, { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 100 });
  fireEvent.pointerMove(viewer, { pointerId: 2, pointerType: 'touch', clientX: 300, clientY: 100 });
  expect(screen.getByLabelText('Zoom level').textContent).toBe('200%');
  fireEvent.pointerUp(viewer, { pointerId: 2, pointerType: 'touch', clientX: 300, clientY: 100 });
  fireEvent.pointerUp(viewer, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
  expect(screen.getByRole('status').textContent).toContain('1 of 2');
  fireEvent.click(screen.getByRole('button', { name: 'Next occasion photo' }));
  expect(screen.getByLabelText('Zoom level').textContent).toBe('100%');
});
it('supports touch double-tap and keeps navigation-button focus during photo changes', () => {
  const viewer = enter();
  for (let i = 0; i < 2; i++) {
    fireEvent.pointerDown(viewer, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 150,
      clientY: 100,
    });
    fireEvent.pointerUp(viewer, { pointerId: 1, pointerType: 'touch', clientX: 150, clientY: 100 });
  }
  expect(screen.getByLabelText('Zoom level').textContent).toBe('200%');
  fireEvent.doubleClick(viewer);
  expect(screen.getByLabelText('Zoom level').textContent).toBe('200%');
  const next = screen.getByRole('button', { name: 'Next occasion photo' });
  next.focus();
  fireEvent.click(next);
  expect(document.activeElement).toBe(next);
  fireEvent.click(screen.getByRole('button', { name: 'Back to Gallery' }));
  expect(document.activeElement?.getAttribute('aria-label')).toBe(
    'Open balloon decorations photo 2',
  );
});
it('lets an admin edit a reused photograph and select another category without uploading it', async () => {
  const image_url = '/images/existing.jpg',
    save = vi.fn<(data: Record<string, unknown>) => Promise<void>>().mockResolvedValue(undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [],
            photos: [
              {
                image_url,
                alt_text: 'Existing alt',
                caption: 'Existing caption',
                occasions: ['Balloon Decorations'],
              },
            ],
          }),
        ),
    ),
  );
  render(<StudioOccasionGallery onSave={save} onDone={() => {}} />);
  const picker = await screen.findByLabelText('Existing gallery photograph');
  fireEvent.change(picker, { target: { value: image_url } });
  await screen.findByLabelText('Photo 1 alt text');
  fireEvent.change(screen.getByLabelText('Photo 1 alt text'), {
    target: { value: 'Green balloon birthday backdrop' },
  });
  fireEvent.change(screen.getByLabelText('Photo 1 caption'), {
    target: { value: 'A green balloon backdrop.' },
  });
  fireEvent.click(screen.getByLabelText('Birthdays'));
  fireEvent.click(screen.getByRole('button', { name: 'Save gallery photos' }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][0]).toMatchObject({
    photos: [image_url],
    additional_occasions: ['Birthdays'],
    photo_details: [
      {
        image_url,
        alt_text: 'Green balloon birthday backdrop',
        caption: 'A green balloon backdrop.',
      },
    ],
  });
  expect(
    vi.mocked(fetch).mock.calls.every(([, init]) => !init?.method || init.method === 'GET'),
  ).toBe(true);
});

it('uses intrinsic photograph proportions and switches the detail panel from a thumbnail', () => {
  const viewer = enter();
  const image = viewer.querySelector('img')!;
  Object.defineProperties(image, {
    naturalWidth: { value: 600 },
    naturalHeight: { value: 900 },
  });
  fireEvent.load(image);
  const layout = viewer.closest<HTMLElement>('.gallery-viewer-layout')!;
  expect(Number(layout.style.getPropertyValue('--gallery-photo-ratio'))).toBeCloseTo(2 / 3);
  const strip = screen.getByRole('group', { name: 'Choose a gallery photo' });
  expect(strip.querySelector('[aria-current="true"]')?.getAttribute('aria-label')).toContain(
    'View photo 1',
  );
  expect(strip.querySelectorAll('img[alt=""]')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
  fireEvent.click(screen.getByRole('button', { name: /View photo 2:/ }));
  expect(screen.getByRole('status').textContent).toContain('2 of 2');
  expect(screen.getByLabelText('Zoom level').textContent).toBe('100%');
  expect(viewer.getAttribute('data-zoomed')).toBe('false');
  expect(
    within(layout.querySelector<HTMLElement>('.gallery-viewer-enquiry')!).getByText(
      'Pink birthday backdrop.',
    ),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: /View photo 2:/ }).getAttribute('aria-current')).toBe(
    'true',
  );
  expect(
    decodeURIComponent(screen.getByRole('link', { name: /Enquire about/ }).getAttribute('href')!),
  ).toContain('promotional/b.jpg');
  expect(layout.style.getPropertyValue('--gallery-photo-ratio')).toBe('1');
  const second = viewer.querySelector('img')!;
  Object.defineProperties(second, {
    naturalWidth: { value: 1200 },
    naturalHeight: { value: 600 },
  });
  fireEvent.load(second);
  expect(layout.style.getPropertyValue('--gallery-photo-ratio')).toBe('2');
});

it('does not reserve space for a thumbnail strip when there is only one design', () => {
  render(<OccasionGallery occasion="Weddings" photos={['/images/a.jpg']} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open weddings photo 1' }));
  expect(screen.queryByRole('group', { name: 'Choose a gallery photo' })).toBeNull();
  expect(screen.getByRole('group', { name: 'Gallery actions' })).toBeTruthy();
});

it('places the selected description above WhatsApp and keeps the carousel image-only', () => {
  const viewer = enter();
  const layout = viewer.closest<HTMLElement>('.gallery-viewer-layout')!;
  const enquiry = layout.querySelector<HTMLElement>('.gallery-viewer-enquiry')!;
  const details = layout.querySelector<HTMLElement>('.gallery-viewer-details')!;
  expect(layout.firstElementChild).toBe(enquiry);
  expect(layout.lastElementChild).toBe(details);
  expect(
    within(enquiry).getByRole('heading', { name: 'Plan your balloon decorations' }),
  ).toBeTruthy();
  const description = within(enquiry).getByText('Jungle-themed first birthday.');
  const button = within(enquiry).getByRole('link', { name: /Enquire about/ });
  expect(
    description.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    within(details).getByRole('heading', { name: 'Explore more decoration ideas' }),
  ).toBeTruthy();
  const strip = within(details).getByRole('group', { name: 'Choose a gallery photo' });
  expect(
    within(strip).getByRole('button', { name: 'View photo 1: Jungle-themed first birthday.' }),
  ).toBeTruthy();
  expect(within(strip).queryByText('Jungle-themed first birthday.')).toBeNull();
  const second = within(strip).getByRole('button', { name: 'View photo 2: Pink birthday backdrop.' });
  expect(within(strip).queryByText('Pink birthday backdrop.')).toBeNull();
  fireEvent.click(second);
  expect(within(enquiry).getByText('Pink birthday backdrop.')).toBeTruthy();
  expect(within(enquiry).queryByText('Jungle-themed first birthday.')).toBeNull();
  expect(second.getAttribute('aria-current')).toBe('true');
  expect(
    decodeURIComponent(
      within(enquiry).getByRole('link', { name: /Enquire about/ }).getAttribute('href')!,
    ),
  ).toContain('promotional/b.jpg');
});

it('uses real alternate text or an honest fallback for captions that are missing', () => {
  render(
    <OccasionGallery
      occasion="Weddings"
      photos={['/images/a.jpg', '/images/b.jpg']}
      altTexts={['A jasmine wedding entrance', 'Weddings decoration photograph']}
      descriptions={['  ', '']}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open weddings photo 1' }));
  const strip = screen.getByRole('group', { name: 'Choose a gallery photo' });
  expect(
    within(strip).getByRole('button', { name: 'View photo 1: A jasmine wedding entrance' }),
  ).toBeTruthy();
  const second = within(strip).getByRole('button', { name: 'View photo 2: Weddings design 2' });
  expect(within(strip).queryByText('A jasmine wedding entrance')).toBeNull();
  expect(within(strip).queryByText('Weddings design 2')).toBeNull();
  const enquiry = document.querySelector<HTMLElement>('.gallery-viewer-enquiry')!;
  expect(within(enquiry).getByText('A jasmine wedding entrance')).toBeTruthy();
  fireEvent.click(second);
  expect(within(enquiry).getByText('Weddings design 2')).toBeTruthy();
});
