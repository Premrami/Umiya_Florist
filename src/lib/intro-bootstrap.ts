export const INTRO_SESSION_KEY = 'umiya-seed-intro-v2';
export const INTRO_DEADLINE_MS = 20000;
export const INTRO_ANIMATION_SECONDS = 9.8;
export const INTRO_INITIALIZATION_DEADLINE_MS = 8000;
export const INTRO_ANIMATION_WATCHDOG_MS = 10800;
export const INTRO_COMPLETE_EVENT = 'umiya:intro-complete';

export interface IntroController {
  phase: 'active' | 'done';
  deadline: number;
  reason?: string;
  close: (reason?: string) => void;
  startAnimation: () => boolean;
}

declare global {
  interface Window {
    __umiyaIntro?: IntroController;
  }
}

// Self-contained: serialized into a native inline head script, not next/script's hydration queue.
// Do not capture module variables here: this must also run when every Next.js chunk fails.
export function installIntroBootstrap(
  storageKey: string,
  deadline: number,
  initializationDeadline = 8000,
  animationWatchdog = 10800,
) {
  if (location.pathname !== '/' || window.__umiyaIntro) return;
  const html = document.documentElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let animationStarted = false;
  let observer: MutationObserver | undefined;
  let preference: MediaQueryList | undefined;
  const completeEvent = 'umiya:intro-complete';
  const controller: IntroController = {
    phase: 'done',
    deadline,
    startAnimation() {
      if (controller.phase !== 'active') return false;
      if (animationStarted) return true;
      const remaining = deadline - performance.now();
      // Never accelerate or cut short the original sequence to fit a late initialization.
      if (remaining < animationWatchdog) {
        controller.close('late-animation');
        return false;
      }
      animationStarted = true;
      clearTimeout(timer);
      timer = setTimeout(() => controller.close('animation-timeout'), animationWatchdog);
      return true;
    },
    close(reason = 'complete') {
      if (controller.phase === 'done' && controller.reason) return;
      controller.phase = 'done';
      controller.reason = reason;
      html.setAttribute('data-umiya-intro', 'done');
      clearTimeout(timer);
      observer?.disconnect();
      document.removeEventListener('click', skip, true);
      document.removeEventListener('keydown', keyboard, true);
      window.removeEventListener('hashchange', hashChanged);
      window.removeEventListener('pagehide', pageHidden);
      preference?.removeEventListener('change', motionChanged);
      document.querySelectorAll('.home-entrance-content').forEach((content) => {
        content.removeAttribute('inert');
        content.removeAttribute('aria-hidden');
      });
      const intro = document.querySelector('.brand-intro');
      if (intro?.contains(document.activeElement)) {
        const main = document.getElementById('main');
        if (main) {
          const hadTabIndex = main.hasAttribute('tabindex');
          if (!hadTabIndex) main.setAttribute('tabindex', '-1');
          main.focus({ preventScroll: true });
          if (!hadTabIndex)
            main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
        }
      }
      window.dispatchEvent(new Event(completeEvent));
    },
  };
  function skip(event: MouseEvent) {
    if (!(event.target instanceof Element) || !event.target.closest('[data-intro-skip]')) return;
    event.preventDefault();
    controller.close('skip');
  }
  function keyboard(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      controller.close('escape');
    } else if (event.key === 'Tab') {
      event.preventDefault();
      document.querySelector<HTMLElement>('[data-intro-skip]')?.focus();
    }
  }
  function hashChanged() {
    if (location.hash && location.hash !== '#home') controller.close('anchor');
  }
  function pageHidden() {
    controller.close('pagehide');
  }
  function motionChanged() {
    if (preference?.matches) controller.close('reduced-motion');
  }
  function lockParsedContent() {
    if (controller.phase !== 'active') return;
    const content = document.querySelector('.home-entrance-content');
    const intro = document.querySelector<HTMLElement>('.brand-intro');
    if (content) {
      content.setAttribute('inert', '');
      content.setAttribute('aria-hidden', 'true');
    }
    if (content && intro) {
      intro.focus({ preventScroll: true });
      observer?.disconnect();
    }
  }
  window.__umiyaIntro = controller;
  html.setAttribute('data-umiya-intro', 'done');
  try {
    const requested = new URLSearchParams(location.search).get('intro');
    const forced = requested === '1'; // Existing explicit replay/preview URL; normal refresh never forces it.
    preference = matchMedia('(prefers-reduced-motion: reduce)');
    let seen: boolean;
    try {
      seen = sessionStorage.getItem(storageKey) === 'seen';
      // Consume the session on entry, so refreshing halfway through cannot restart the intro.
      sessionStorage.setItem(storageKey, 'seen');
    } catch {
      controller.close('storage-unavailable');
      return;
    }
    if (
      preference.matches ||
      requested === '0' ||
      (!forced && (seen || (location.hash && location.hash !== '#home')))
    ) {
      controller.close('bypass');
      return;
    }
    const remaining = Math.min(deadline, initializationDeadline) - performance.now();
    if (remaining <= 0) {
      controller.close('deadline');
      return;
    }
    // Arm the initialization deadline BEFORE showing anything or waiting for React/GSAP.
    // A confirmed animation start gets its full cinematic duration plus a small safety margin.
    timer = setTimeout(() => controller.close('deadline'), remaining);
    controller.phase = 'active';
    html.setAttribute('data-umiya-intro', 'active');
    document.addEventListener('click', skip, true);
    document.addEventListener('keydown', keyboard, true);
    window.addEventListener('hashchange', hashChanged);
    window.addEventListener('pagehide', pageHidden);
    preference.addEventListener('change', motionChanged);
    observer = new MutationObserver(lockParsedContent);
    observer.observe(html, { childList: true, subtree: true });
    lockParsedContent();
  } catch {
    controller.close('bootstrap-error');
  }
}

export const introBootstrapScript = `(${installIntroBootstrap.toString()})(${JSON.stringify(INTRO_SESSION_KEY)},${INTRO_DEADLINE_MS},${INTRO_INITIALIZATION_DEADLINE_MS},${INTRO_ANIMATION_WATCHDOG_MS});`;

export function subscribeIntro(update: () => void) {
  window.addEventListener(INTRO_COMPLETE_EVENT, update);
  return () => window.removeEventListener(INTRO_COMPLETE_EVENT, update);
}
export const introReady = () => window.__umiyaIntro?.phase !== 'active';
export const introServerSnapshot = () => false;
