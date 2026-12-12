// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  INTRO_DEADLINE_MS,
  INTRO_INITIALIZATION_DEADLINE_MS,
  INTRO_ANIMATION_WATCHDOG_MS,
  installIntroBootstrap,
  INTRO_SESSION_KEY,
  introBootstrapScript,
  introReady,
} from '../src/lib/intro-bootstrap';

let preference: EventTarget & { matches: boolean };
const boot = () => window.eval(introBootstrapScript);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.restoreAllMocks();
  delete window.__umiyaIntro;
  history.replaceState(null, '', '/');
  document.documentElement.removeAttribute('data-umiya-intro');
  document.body.style.overflow = '';
  document.body.innerHTML = `<section class="brand-intro" tabindex="-1"><a href="#main" data-intro-skip>Skip intro</a></section><div class="home-entrance-content"><main id="main"><a href="#contact">Contact</a></main></div>`;
  sessionStorage.clear();
  preference = Object.assign(new EventTarget(), { matches: false });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => preference });
});
afterEach(() => {
  window.__umiyaIntro?.close('test-cleanup');
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it('locks only the first homepage visit, consumes the existing session flag immediately, and releases at the initialization deadline without React', () => {
  boot();
  expect(window.__umiyaIntro?.phase).toBe('active');
  expect(sessionStorage.getItem(INTRO_SESSION_KEY)).toBe('seen');
  expect(document.querySelector('.home-entrance-content')?.hasAttribute('inert')).toBe(true);
  expect(document.activeElement).toBe(document.querySelector('.brand-intro'));
  vi.advanceTimersByTime(INTRO_INITIALIZATION_DEADLINE_MS);
  expect(introReady()).toBe(true);
  expect(document.querySelector('.home-entrance-content')?.hasAttribute('inert')).toBe(false);
  expect(document.querySelector('.home-entrance-content')?.hasAttribute('aria-hidden')).toBe(false);
  expect(document.documentElement.getAttribute('data-umiya-intro')).toBe('done');
  expect(document.activeElement?.id).toBe('main');
});
it('uses the remaining navigation budget rather than restarting the initialization timer at hydration', () => {
  vi.advanceTimersByTime(2500);
  boot();
  vi.advanceTimersByTime(INTRO_INITIALIZATION_DEADLINE_MS - 2500 - 1);
  expect(introReady()).toBe(false);
  vi.advanceTimersByTime(1);
  expect(introReady()).toBe(true);
});
it('never starts an intro when initialization itself arrives after the deadline', () => {
  vi.advanceTimersByTime(INTRO_DEADLINE_MS + 10);
  boot();
  expect(introReady()).toBe(true);
  expect(document.querySelector('.home-entrance-content')?.hasAttribute('inert')).toBe(false);
});
it('skips before paint for a returning browser session without waiting for React', () => {
  sessionStorage.setItem(INTRO_SESSION_KEY, 'seen');
  const timeout = vi.spyOn(window, 'setTimeout');
  boot();
  expect(introReady()).toBe(true);
  expect(document.documentElement.getAttribute('data-umiya-intro')).toBe('done');
  expect(timeout.mock.calls.some(([, delay]) => delay === INTRO_INITIALIZATION_DEADLINE_MS)).toBe(
    false,
  );
});
it.each(['getItem', 'setItem'] as const)(
  'fails open when session storage %s is unavailable',
  (method) => {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error('Storage blocked');
    });
    boot();
    expect(introReady()).toBe(true);
    expect(document.querySelector('.home-entrance-content')?.hasAttribute('inert')).toBe(false);
  },
);
it('handles Skip before hydration, without depending on a React event handler', () => {
  boot();
  (document.querySelector('[data-intro-skip]') as HTMLAnchorElement).click();
  expect(introReady()).toBe(true);
  expect(window.__umiyaIntro?.reason).toBe('skip');
  expect(document.activeElement?.id).toBe('main');
});
it('keeps Escape and keyboard focus containment, then removes the focus trap on close', () => {
  boot();
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true }),
  );
  expect(document.activeElement).toBe(document.querySelector('[data-intro-skip]'));
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true }),
  );
  expect(introReady()).toBe(true);
  const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
  document.dispatchEvent(tab);
  expect(tab.defaultPrevented).toBe(false);
});
it('honours reduced motion initially and when the preference changes during the intro', () => {
  preference.matches = true;
  boot();
  expect(introReady()).toBe(true);
  delete window.__umiyaIntro;
  sessionStorage.clear();
  preference.matches = false;
  boot();
  preference.matches = true;
  preference.dispatchEvent(new Event('change'));
  expect(introReady()).toBe(true);
});
it('bypasses deep links and the existing explicit bypass, and preserves the intentional replay URL', () => {
  for (const path of ['/#contact', '/?intro=0']) {
    delete window.__umiyaIntro;
    sessionStorage.clear();
    history.replaceState(null, '', path);
    boot();
    expect(introReady()).toBe(true);
  }
  delete window.__umiyaIntro;
  history.replaceState(null, '', '/?intro=1');
  boot();
  expect(introReady()).toBe(false);
});
it('does not interfere with admin, authentication or other public pages', () => {
  for (const path of ['/admin/dashboard', '/login', '/privacy']) {
    history.replaceState(null, '', path);
    boot();
    expect(window.__umiyaIntro).toBeUndefined();
    expect(sessionStorage.getItem(INTRO_SESSION_KEY)).toBeNull();
  }
});
it('closes before back-forward caching and does not start a second controller on client navigation', () => {
  boot();
  const original = window.__umiyaIntro;
  boot();
  expect(window.__umiyaIntro).toBe(original);
  window.dispatchEvent(new Event('pagehide'));
  expect(introReady()).toBe(true);
  boot();
  expect(window.__umiyaIntro).toBe(original);
  expect(introReady()).toBe(true);
});

it('allows the original full cinematic sequence after slow initialization, then fails open if completion is lost', () => {
  boot();
  vi.advanceTimersByTime(6000);
  expect(window.__umiyaIntro?.startAnimation()).toBe(true);
  vi.advanceTimersByTime(9800);
  expect(introReady()).toBe(false);
  vi.advanceTimersByTime(INTRO_ANIMATION_WATCHDOG_MS - 9800);
  expect(introReady()).toBe(true);
  expect(window.__umiyaIntro?.reason).toBe('animation-timeout');
});
it('does not extend the watchdog when animation start is reported again', () => {
  boot();
  window.__umiyaIntro?.startAnimation();
  vi.advanceTimersByTime(6000);
  window.__umiyaIntro?.startAnimation();
  vi.advanceTimersByTime(INTRO_ANIMATION_WATCHDOG_MS - 6000);
  expect(introReady()).toBe(true);
});
it('never starts a shortened animation when it cannot fit within the absolute deadline', () => {
  installIntroBootstrap(INTRO_SESSION_KEY, 10000);
  expect(window.__umiyaIntro?.startAnimation()).toBe(false);
  expect(introReady()).toBe(true);
  expect(window.__umiyaIntro?.reason).toBe('late-animation');
});
