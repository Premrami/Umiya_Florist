'use client';

import { cloneElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

export function DecorationGrid({
  cards,
  expanded,
  onExpandedChange,
}: {
  cards: ReactElement<{ hidden?: boolean; inactive?: boolean }>[];
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const animation = useRef<Animation | null>(null);
  const frame = useRef(0);
  const needsScroll = useRef(false);
  const pending = useRef<{ from: number; expanding: boolean; animate: boolean } | null>(null);
  const [collapsing, setCollapsing] = useState(false);

  const clearAnimation = useCallback(() => {
    if (animation.current) {
      animation.current.onfinish = null;
      animation.current.cancel();
      animation.current = null;
    }
    if (grid.current) grid.current.style.overflow = '';
  }, []);

  const keepToggleInView = useCallback(() => {
    const button = toggle.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const headerBottom =
      document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
    const dock = document.querySelector<HTMLElement>('.website .mobile-dock');
    const bottom =
      dock && getComputedStyle(dock).display !== 'none'
        ? dock.getBoundingClientRect().top - 12
        : window.innerHeight - 20;
    if (rect.top < headerBottom + 12 || rect.bottom > bottom) {
      window.scrollTo({
        top: Math.max(0, window.scrollY + rect.bottom - bottom),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
    button.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const action = pending.current;
    const element = grid.current;
    if (!element) return;
    if (!action) {
      if (!expanded && !collapsing) {
        clearAnimation();
        if (needsScroll.current) {
          needsScroll.current = false;
          frame.current = requestAnimationFrame(keepToggleInView);
        }
      }
      return;
    }
    pending.current = null;
    clearAnimation();
    if (!action.animate) {
      needsScroll.current = false;
      if (!action.expanding) frame.current = requestAnimationFrame(keepToggleInView);
      return;
    }
    const top = element.getBoundingClientRect().top;
    const firstThree = [...element.children].slice(0, 3);
    const height = action.expanding
      ? element.scrollHeight
      : Math.max(...firstThree.map((card) => card.getBoundingClientRect().bottom - top));
    element.style.overflow = 'clip';
    const motion = element.animate([{ height: `${action.from}px` }, { height: `${height}px` }], {
      duration: 300,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
    animation.current = motion;
    motion.onfinish = () => {
      if (action.expanding) clearAnimation();
      else setCollapsing(false);
    };
  }, [expanded, collapsing, clearAnimation, keepToggleInView]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      clearAnimation();
    },
    [clearAnimation],
  );

  const changeExpanded = () => {
    const element = grid.current;
    if (!element) return;
    cancelAnimationFrame(frame.current);
    const expanding = !expanded;
    needsScroll.current = !expanding;
    const animate =
      !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      typeof element.animate === 'function';
    pending.current = { from: element.getBoundingClientRect().height, expanding, animate };
    setCollapsing(!expanding && animate);
    onExpandedChange(expanding);
  };

  return (
    <>
      <div ref={grid} id="decoration-more-cards" className="decoration-card-grid">
        {cards.map((card, index) =>
          cloneElement(card, {
            hidden: index >= 3 && !expanded && !collapsing,
            inactive: index >= 3 && !expanded,
          }),
        )}
      </div>
      <div className="decoration-toggle">
        <button
          ref={toggle}
          type="button"
          className="button"
          aria-expanded={expanded}
          aria-controls="decoration-more-cards"
          onClick={changeExpanded}
        >
          {expanded ? 'View Less' : 'View All Decorations'}
        </button>
      </div>
    </>
  );
}
