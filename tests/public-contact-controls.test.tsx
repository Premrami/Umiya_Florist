// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ pathname: '/' as string | null }));
vi.mock('next/navigation', () => ({ usePathname: () => state.pathname }));
import { PublicContactControls } from '../src/components/public-contact-controls';
afterEach(cleanup);
it.each([
  '/admin',
  '/admin/settings',
  '/admin/preview',
  '/login',
  '/login/recover',
  '/auth/callback',
  '/api/public/inquiries',
  null,
])('keeps contact controls off private and system route %s', (pathname) => {
  state.pathname = pathname;
  expect(render(createElement(PublicContactControls)).container.childElementCount).toBe(0);
});
it.each(['/', '/privacy', '/missing-page'])(
  'provides branded public contact controls on %s',
  (pathname) => {
    state.pathname = pathname;
    render(createElement(PublicContactControls));
    expect(screen.queryByRole('navigation', { name: 'Quick contact' })).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Chat with Umiya Florist' }).getAttribute('title'),
    ).toBe('Chat with Umiya Florist');
  },
);
