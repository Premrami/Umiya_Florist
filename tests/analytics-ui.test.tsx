// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, act } from '@testing-library/react';
import { createElement, StrictMode } from 'react';
const mocks = vi.hoisted(() => ({
  path: '/',
  event: vi.fn(),
  lead: vi.fn(),
  page: vi.fn(),
  restore: vi.fn(() => null),
  choose: vi.fn(),
  production: [] as boolean[],
}));
vi.mock('next/navigation', () => ({ usePathname: () => mocks.path }));
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement('img', { src, alt }),
}));
vi.mock('../src/lib/analytics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/analytics')>();
  return {
    ...actual,
    trackAnalytics: mocks.event,
    trackGalleryView: (category: string) => {
      mocks.event('gallery_view', { decoration_category: category });
      return true;
    },
    trackConfirmedEnquiry: mocks.lead,
    setAnalyticsRuntime: vi.fn(),
    AnalyticsRuntime: class {
      constructor(config: { production: boolean }) {
        mocks.production.push(config.production);
      }
      restore = mocks.restore;
      page = mocks.page;
      choose = mocks.choose;
    },
  };
});
import {
  AnalyticsConsentBanner,
  CookiePreferencesButton,
} from '../src/components/analytics-consent';
import { ANALYTICS_CONSENT_KEY } from '../src/lib/analytics';
import { OccasionGallery } from '../src/components/occasion-gallery';
import { Website } from '../src/components/website';
const fixture = {
  preview: false,
  sections: {},
  settings: {},
  catalog: [],
  portfolio: [],
  testimonials: [],
  services: [],
  social: [],
  faqs: [],
};
beforeEach(() => {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  });
  vi.clearAllMocks();
  mocks.path = '/';
  localStorage.clear();
  delete window.__umiyaIntro;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    fn();
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function () {
      this.setAttribute('open', '');
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function () {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete window.__umiyaIntro;
});
const banner = () =>
  render(
    <>
      <AnalyticsConsentBanner production={false} measurementId="G-1QBZ4YJLR1" />
      <CookiePreferencesButton />
    </>,
  );
it('offers equally accessible accept and decline and reopens preferences after choosing', () => {
  banner();
  expect(screen.getByText(/Local or preview environment/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
  expect(mocks.choose).toHaveBeenCalledWith('declined');
  expect(screen.queryByRole('button', { name: 'Accept Analytics' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cookie Preferences' }));
  fireEvent.click(screen.getByRole('button', { name: 'Accept Analytics' }));
  expect(mocks.choose).toHaveBeenCalledWith('accepted');
  expect(mocks.production.every((p) => p === false)).toBe(true);
});
it('remembers a stored choice and hides controls on private routes', () => {
  localStorage.setItem(ANALYTICS_CONSENT_KEY, 'declined');
  banner();
  expect(screen.queryByText('Your Cookie Preferences')).toBeNull();
  cleanup();
  mocks.path = '/admin';
  banner();
  expect(screen.queryByText('Your Cookie Preferences')).toBeNull();
});
it('keeps the consent banner out of the cinematic intro and tracks only actual completion and skip reasons', () => {
  window.__umiyaIntro = {
    phase: 'active',
    deadline: 20000,
    close: () => {},
    startAnimation: () => true,
  };
  banner();
  expect(screen.queryByRole('button', { name: 'Accept Analytics' })).toBeNull();
  for (const reason of [
    'skip',
    'escape',
    'animation-complete',
    'animation-error',
    'bypass',
    'deadline',
  ]) {
    act(() => {
      window.__umiyaIntro!.reason = reason;
      window.__umiyaIntro!.phase = 'done';
      window.dispatchEvent(new Event('umiya:intro-complete'));
    });
  }
  expect(mocks.event.mock.calls.map((c) => c[0])).toEqual([
    'intro_skip',
    'intro_skip',
    'intro_complete',
  ]);
  expect(screen.getByRole('button', { name: 'Accept Analytics' })).toBeTruthy();
});
it('tracks contact links with a safe location, without copying the clicked URL or text', () => {
  render(
    <>
      <AnalyticsConsentBanner production={false} measurementId="G-1QBZ4YJLR1" />
      <footer>
        <a href="tel:+919876543210" onClick={(e) => e.preventDefault()}>
          Private customer phone
        </a>
        <a href="mailto:private@example.com" onClick={(e) => e.preventDefault()}>
          Private email
        </a>
        <a href="https://wa.me/123?text=private-message" onClick={(e) => e.preventDefault()}>
          WhatsApp
        </a>
        <a href="https://www.instagram.com/_umiyaflorist/" onClick={(e) => e.preventDefault()}>
          Instagram
        </a>
      </footer>
    </>,
  );
  for (const name of ['Private customer phone', 'Private email', 'WhatsApp', 'Instagram'])
    fireEvent.click(screen.getByRole('link', { name }));
  expect(mocks.event.mock.calls.map((c) => c[0])).toEqual([
    'phone_click',
    'email_click',
    'whatsapp_click',
    'instagram_click',
  ]);
  expect(JSON.stringify(mocks.event.mock.calls)).not.toMatch(
    /9876543210|private@example|private-message|wa.me/,
  );
});
it('tracks gallery and photo impressions once under strict rendering, without captions or URLs', () => {
  render(
    <StrictMode>
      <OccasionGallery
        occasion="Weddings"
        photos={['/one.jpg', '/two.jpg']}
        descriptions={['Private caption one', 'Private caption two']}
      />
    </StrictMode>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open weddings photo 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next occasion photo' }));
  expect(mocks.event.mock.calls.map((c) => c[0])).toEqual([
    'gallery_view',
    'gallery_photo_view',
    'gallery_photo_view',
  ]);
  expect(JSON.stringify(mocks.event.mock.calls)).not.toMatch(/Private caption|one.jpg|two.jpg/);
});
it('counts enquiry success only when the backend confirms received=true and retains retry key on failure', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Please retry' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ received: false }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ received: true }) });
  vi.stubGlobal('fetch', fetcher);
  render(<Website content={fixture} />);
  const form = screen.getByRole('button', { name: 'Send Your Enquiry' }).closest('form')!;
  fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), {
    target: { value: 'Test Only' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'Phone number' }), {
    target: { value: '+919876543210' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'What can we create for you?' }), {
    target: { value: 'Local mocked test only' },
  });
  fireEvent.submit(form);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  await screen.findByText('Please retry');
  expect(mocks.lead).not.toHaveBeenCalled();
  fireEvent.submit(form);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  await screen.findByText('Your enquiry could not be confirmed. Please retry.');
  expect(mocks.lead).not.toHaveBeenCalled();
  fireEvent.submit(form);
  await waitFor(() => expect(mocks.lead).toHaveBeenCalledTimes(1));
  const keys = fetcher.mock.calls.map((c) => JSON.parse(c[1].body).idempotency_key);
  expect(new Set(keys).size).toBe(1);
  expect(mocks.lead).toHaveBeenCalledWith(keys[0], 'General');
  expect(screen.getByRole('heading', { name: 'Enquiry Sent' })).toBeTruthy();
});
it('tracks popup opening without including user supplied form values', () => {
  render(<Website content={fixture} />);
  fireEvent.click(screen.getByRole('button', { name: 'Enquire About Daily Flowers' }));
  expect(mocks.event).toHaveBeenCalledWith('enquiry_form_open', {
    enquiry_type: 'Pooja Flower Subscription',
  });
});
it('blocks double submission and emits no lead until the backend confirms success', async () => {
  let confirm!: (value: unknown) => void;
  const fetcher = vi.fn(
    () =>
      new Promise((resolve) => {
        confirm = resolve;
      }),
  );
  vi.stubGlobal('fetch', fetcher);
  render(<Website content={fixture} />);
  const button = screen.getByRole('button', { name: 'Send Your Enquiry' }) as HTMLButtonElement;
  const form = button.closest('form')!;
  fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), {
    target: { value: 'Test Only' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'Phone number' }), {
    target: { value: '+919876543210' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'What can we create for you?' }), {
    target: { value: 'Local mocked test only' },
  });
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(button.disabled).toBe(true);
  expect(mocks.lead).not.toHaveBeenCalled();
  await act(async () => confirm({ ok: true, json: async () => ({ received: true }) }));
  expect(mocks.lead).toHaveBeenCalledTimes(1);
});
it('does not submit or track a lead when client validation fails', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  render(<Website content={fixture} />);
  fireEvent.submit(screen.getByRole('button', { name: 'Send Your Enquiry' }).closest('form')!);
  expect(fetcher).not.toHaveBeenCalled();
  expect(mocks.lead).not.toHaveBeenCalled();
});
