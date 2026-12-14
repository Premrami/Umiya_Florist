// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement('img', { src, alt }),
}));
import { OccasionGallery } from '../src/components/occasion-gallery';
import { GalleryPhotoEnquiry } from '../src/components/gallery-photo-enquiry';
import { galleryEnquiry, publicGalleryPhotoUrl } from '../src/lib/gallery-enquiry';
const photos = [
  'https://vifalletmprlnhtubwcw.supabase.co/storage/v1/object/public/promotional/a755e15a-94d8-43f7-a9f2-f454df9e59a1.jpg',
  'https://vifalletmprlnhtubwcw.supabase.co/storage/v1/object/public/promotional/133c399a-a1c5-4525-a222-8794064e3826.jpg',
];
const descriptions = [
  'Green and gold jungle birthday decorations.',
  'Blush pink birthday backdrop.',
];
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function message() {
  const url = new URL(screen.getByRole('link', { name: /Enquire about/ }).getAttribute('href')!);
  expect(url.origin + url.pathname).toBe('https://wa.me/919624134939');
  return url.searchParams.get('text');
}
it('uses the exact selected public photograph and caption across every category', () => {
  for (const occasion of [
    'Weddings',
    'Engagements',
    'Birthdays',
    'Anniversaries',
    'Corporate Events',
    'Home Decorations',
    'Artificial Flowers',
    'Balloon Decorations',
    'Custom Events',
  ]) {
    const view = render(
      <OccasionGallery occasion={occasion} photos={photos} descriptions={descriptions} />,
    );
    expect(screen.queryByRole('group', { name: 'Gallery actions' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Open ${occasion.toLowerCase()} photo 1` }));
    expect(message()).toBe(
      `Hi Umiya Florist,\n\nI'm interested in this design from your ${occasion} gallery. Could you please share the pricing and further details?\n\nSelected design: ${descriptions[0]}\n\nReference: ${photos[0]}`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next occasion photo' }));
    expect(message()).toContain(`Selected design: ${descriptions[1]}\n\nReference: ${photos[1]}`);
    expect(message()).not.toContain(photos[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Previous occasion photo' }));
    expect(message()).toContain(photos[0]);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next occasion photo' }), {
      key: 'ArrowRight',
    });
    expect(message()).toContain(photos[1]);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next occasion photo' }), {
      key: 'ArrowLeft',
    });
    expect(message()).toContain(photos[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Back to Gallery' }));
    expect(screen.queryByRole('group', { name: 'Gallery actions' })).toBeNull();
    view.unmount();
  }
});
it('rejects signed, credential-bearing, nonpublic and unrelated reference URLs', () => {
  for (const source of [
    photos[0] + '?token=private',
    photos[0] + '#secret',
    photos[0].replace('https://', 'https://user:pass@'),
    photos[0].replace('/object/public/', '/object/sign/'),
    'https://example.com/photo.jpg',
    '//example.com/images/a.jpg',
    'javascript:alert(1)',
    'http://localhost/images/a.jpg',
  ])
    expect(publicGalleryPhotoUrl(source)).toBeUndefined();
  expect(publicGalleryPhotoUrl(photos[0])).toBe(photos[0]);
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.umiyaflorist.com');
  expect(publicGalleryPhotoUrl('/images/project.jpg')).toBe(
    'https://www.umiyaflorist.com/images/project.jpg',
  );
  expect(galleryEnquiry('Weddings', photos[0], 'Roses & jasmine + details')?.text).toContain(
    'Roses & jasmine + details',
  );
});
it('uses alt text or a numbered title when a caption is missing', () => {
  render(
    <OccasionGallery
      occasion="Weddings"
      photos={photos}
      altTexts={['A jasmine wedding entrance']}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open weddings photo 1' }));
  expect(message()).toContain('Selected design: A jasmine wedding entrance');
  fireEvent.click(screen.getByRole('button', { name: 'Next occasion photo' }));
  expect(message()).toContain('Selected design: Weddings design 2');
});
function nativeSupport() {
  const share = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue(undefined);
  const canShare = vi.fn(() => true);
  vi.stubGlobal('navigator', { share, canShare });
  const fetcher = vi.fn(async () => ({
    ok: true,
    headers: new Headers({ 'content-type': 'image/jpeg' }),
    blob: async () => new Blob(['photo bytes'], { type: 'image/jpeg' }),
  }));
  vi.stubGlobal('fetch', fetcher);
  return { share, canShare, fetcher };
}
it('prepares the actual image file before showing Share Photo and shares only on a click', async () => {
  const { share, fetcher } = nativeSupport();
  const view = render(
    <GalleryPhotoEnquiry
      occasion="Balloon Decorations"
      source={photos[0]}
      title={descriptions[0]}
    />,
  );
  const button = await screen.findByRole('button', { name: 'Share Photo' });
  expect(share).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledWith(
    photos[0],
    expect.objectContaining({ credentials: 'omit', mode: 'cors', redirect: 'error' }),
  );
  fireEvent.click(button);
  await waitFor(() => expect(share).toHaveBeenCalledOnce());
  expect(share.mock.calls[0][0].files?.[0]).toBeInstanceOf(File);
  expect(share.mock.calls[0][0].text).toContain(photos[0]);
  view.rerender(
    <GalleryPhotoEnquiry
      occasion="Balloon Decorations"
      source={photos[1]}
      title={descriptions[1]}
    />,
  );
  await screen.findByRole('button', { name: 'Share Photo' });
  fireEvent.click(screen.getByRole('button', { name: 'Share Photo' }));
  await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
  expect(share.mock.calls[1][0].text).toContain(photos[1]);
  expect(share.mock.calls[1][0].text).not.toContain(photos[0]);
});
it('keeps the WhatsApp fallback when file sharing is unsupported or a download fails', async () => {
  const { canShare, fetcher } = nativeSupport();
  canShare.mockReturnValue(false);
  const view = render(
    <GalleryPhotoEnquiry occasion="Weddings" source={photos[0]} title={descriptions[0]} />,
  );
  expect(screen.queryByRole('button', { name: 'Share Photo' })).toBeNull();
  await waitFor(() => expect(canShare).toHaveBeenCalled());
  expect(message()).toContain(photos[0]);
  view.unmount();
  canShare.mockReturnValue(true);
  fetcher.mockClear();
  fetcher.mockRejectedValueOnce(new TypeError('CORS failure'));
  render(<GalleryPhotoEnquiry occasion="Weddings" source={photos[1]} title={descriptions[1]} />);
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  expect(screen.queryByRole('button', { name: 'Share Photo' })).toBeNull();
  expect(message()).toContain(photos[1]);
});
it('handles share cancellation silently and reports failure without launching WhatsApp automatically', async () => {
  const { share } = nativeSupport();
  share.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));
  render(<GalleryPhotoEnquiry occasion="Weddings" source={photos[0]} title={descriptions[0]} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Share Photo' }));
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Share Photo' }) as HTMLButtonElement).disabled,
    ).toBe(false),
  );
  expect(screen.queryByText(/Photo sharing is unavailable/)).toBeNull();
  share.mockRejectedValueOnce(new Error('Share failed'));
  fireEvent.click(screen.getByRole('button', { name: 'Share Photo' }));
  await screen.findByText(/Photo sharing is unavailable/);
  expect(message()).toContain(photos[0]);
});
