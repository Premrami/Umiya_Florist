// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const animation = vi.hoisted(() => ({ context: vi.fn(), revert: vi.fn() }));
vi.mock('gsap', () => ({
  default: {
    context: animation.context,
    set: vi.fn(),
    timeline: () => {
      const timeline = {
        set: () => timeline,
        to: () => timeline,
        fromTo: () => timeline,
        timeScale: () => timeline,
      };
      return timeline;
    },
  },
}));
vi.mock('next/image', () => ({
  default: (props: any) => {
    const clean = { ...props };
    delete clean.preload;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...clean} alt={clean.alt ?? ''} />;
  },
}));
import { HomeEntrance } from '../src/components/home-entrance';
import {
  installIntroBootstrap,
  INTRO_DEADLINE_MS,
  INTRO_SESSION_KEY,
} from '../src/lib/intro-bootstrap';
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.clearAllMocks();
  delete window.__umiyaIntro;
  document.documentElement.removeAttribute('data-umiya-intro');
  sessionStorage.clear();
  history.replaceState({}, '', '/');
  document.body.style.overflow = 'auto';
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
  Object.defineProperty(SVGElement.prototype, 'getTotalLength', {
    value: () => 200,
    configurable: true,
  });
  animation.context.mockImplementation((callback: () => void) => {
    callback();
    return { revert: animation.revert, add: (setup: () => void) => setup() };
  });
});
afterEach(() => {
  window.__umiyaIntro?.close('test-cleanup');
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const enter = () => {
  installIntroBootstrap(INTRO_SESSION_KEY, INTRO_DEADLINE_MS);
  return render(
    <HomeEntrance>
      <main>Website content</main>
    </HomeEntrance>,
  );
};
describe('homepage entrance accessibility and recovery', () => {
  it('allows skipping and restores access to the website and page scrolling', async () => {
    const { container } = enter();
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector('.home-entrance-content')?.hasAttribute('inert')).toBe(true);
    expect(document.documentElement.getAttribute('data-umiya-intro')).toBe('active');
    fireEvent.click(screen.getByRole('link', { name: /Skip intro/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.querySelector('.home-entrance-content')?.hasAttribute('inert')).toBe(false);
    expect(document.body.style.overflow).toBe('auto');
    expect(sessionStorage.getItem('umiya-seed-intro-v2')).toBe('seen');
  });
  it('supports Escape dismissal and cleans up animation work', async () => {
    enter();
    await act(() => vi.dynamicImportSettled());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(animation.revert).toHaveBeenCalled();
  });
  it('does not replay the landing intro when returning in the same browser session', async () => {
    sessionStorage.setItem('umiya-seed-intro-v2', 'seen');
    enter();
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(() => vi.dynamicImportSettled());
    expect(animation.context).not.toHaveBeenCalled();
  });
  it('keeps direct section links accessible without an intro', () => {
    history.replaceState({}, '', '/#about');
    enter();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('supports explicitly skipping the intro', () => {
    history.replaceState({}, '', '/?intro=0');
    enter();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('bypasses the animation for reduced-motion visitors', () => {
    vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
    enter();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(animation.context).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe('auto');
  });
  it('fails open if animation setup throws', async () => {
    animation.context.mockImplementation(() => {
      throw new Error('Animation unavailable');
    });
    enter();
    await act(() => vi.dynamicImportSettled());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
  });
  it('reverts partial animation setup before opening the homepage on an error', async () => {
    animation.context.mockReturnValue({
      revert: animation.revert,
      add: () => {
        throw new Error('Partial animation setup failed');
      },
    });
    enter();
    await act(() => vi.dynamicImportSettled());
    expect(animation.revert).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.documentElement.getAttribute('data-umiya-intro')).toBe('done');
  });
  it('opens the website even if the animation completion callback never runs', async () => {
    enter();
    await act(() => vi.dynamicImportSettled());
    act(() => {
      vi.advanceTimersByTime(INTRO_DEADLINE_MS);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
  });
  it('never starts a late-loaded animation after an early skip', async () => {
    enter();
    fireEvent.click(screen.getByRole('link', { name: /Skip intro/ }));
    await act(() => vi.dynamicImportSettled());
    expect(animation.context).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe('auto');
  });
});
