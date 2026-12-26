// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { TestimonialCards } from '../src/components/testimonial-cards';
import type { Testimonial } from '../src/lib/testimonials';
const reviews: Testimonial[] = Array.from({ length: 7 }, (_, i) => ({
  id: String(i),
  display_name: `Local test record ${i + 1}`,
  quote: 'Test fixture only. Not a customer review.',
  permission_confirmed: true,
  status: 'published',
}));
function viewport(width: number) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: width >= (query.includes('1024') ? 1024 : 640),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}
beforeEach(() => viewport(1440));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe('responsive accessible testimonial cards', () => {
  it('preserves the empty approved section without creating empty cards', () => {
    const { container } = render(<TestimonialCards reviews={[]} />);
    expect(container.innerHTML).toBe('');
  });
  it.each([
    [1440, 3],
    [800, 2],
    [390, 1],
    [320, 1],
  ])('shows %s width with %s cards per page', (width, count) => {
    viewport(width);
    render(<TestimonialCards reviews={reviews} />);
    expect(screen.getAllByRole('article')).toHaveLength(count);
  });
  it('supports next, previous and keyboard-operable native controls without autoplay', () => {
    render(<TestimonialCards reviews={reviews} />);
    expect(
      (screen.getByRole('button', { name: 'Previous testimonials' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next testimonials' }));
    expect(screen.getByRole('status').textContent).toBe('4–6 of 7 testimonials');
    expect(screen.queryByText('Local test record 1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next testimonials' }));
    expect(screen.getByRole('status').textContent).toBe('7–7 of 7 testimonials');
    expect(
      (screen.getByRole('button', { name: 'Next testimonials' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Previous testimonials' }));
    expect(screen.getByRole('status').textContent).toBe('4–6 of 7 testimonials');
  });
  it('does not invent a rating or date for existing records', () => {
    render(<TestimonialCards reviews={[reviews[0]]} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(document.querySelector('time')).toBeNull();
    expect(screen.getByText('Customer testimonial · collected directly')).toBeTruthy();
  });
  it('distinguishes a permitted Google source and shows only supplied stars/date', () => {
    render(
      <TestimonialCards
        reviews={[
          {
            ...reviews[0],
            review_source: 'google',
            source_url: 'https://www.google.com/maps?cid=11636150781021744443',
            rating: 4,
            review_date: '2026-12-15',
          },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: '4 out of 5 stars' })).toBeTruthy();
    expect(screen.queryByText(/shared with permission/i)).toBeNull();
    expect(document.querySelector('.testimonial-source')).toBeNull();
    expect(screen.getByText('15 December 2026').getAttribute('datetime')).toBe('2026-12-15');
    expect(screen.getByRole('link', { name: /View on Google/ }).getAttribute('rel')).toBe(
      'noopener noreferrer nofollow',
    );
  });
  it.each(['https://share.google/TestToken', 'https://maps.app.goo.gl/TestToken'])(
    'links Google sharing references safely: %s',
    (source_url) => {
      render(
        <TestimonialCards reviews={[{ ...reviews[0], review_source: 'google', source_url }]} />,
      );
      const link = screen.getByRole('link', { name: /View on Google/ });
      expect(link.getAttribute('href')).toBe(source_url);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    },
  );
  it('updates the visible page after removal without leaving an empty carousel', () => {
    const { rerender } = render(<TestimonialCards reviews={reviews} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next testimonials' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next testimonials' }));
    rerender(<TestimonialCards reviews={reviews.slice(0, 1)} />);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Next testimonials' })).toBeNull();
  });
});
