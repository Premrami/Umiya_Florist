import { describe, expect, it } from 'vitest';
import { specs } from '../src/lib/modules';
import {
  googleReviewUrl,
  publishedTestimonials,
  testimonialDate,
  type Testimonial,
} from '../src/lib/testimonials';
const base: Testimonial = {
  id: 'test',
  display_name: 'Local test record',
  quote: 'Test fixture only, not customer feedback.',
  permission_confirmed: true,
  status: 'published',
};
describe('testimonial publication and genuine metadata', () => {
  it('requires both published status and an explicit boolean permission', () => {
    expect(
      publishedTestimonials([
        base,
        { ...base, id: 'draft', status: 'draft' },
        { ...base, id: 'archive', status: 'archived' },
        { ...base, id: 'unapproved', permission_confirmed: false },
        { ...base, id: 'missing', permission_confirmed: undefined },
        { ...base, id: 'legacy', status: undefined },
        { ...base, id: 'empty', quote: ' ' },
      ]).map((r) => r.id),
    ).toEqual(['test']);
  });
  it('orders selected testimonials with deterministic ties without mutating input', () => {
    const rows = [
      { ...base, id: 'b', sort_order: 2 },
      { ...base, id: 'c', sort_order: 1 },
      { ...base, id: 'a', sort_order: 1 },
    ];
    expect(publishedTestimonials(rows).map((r) => r.id)).toEqual(['a', 'c', 'b']);
    expect(rows[0].id).toBe('b');
  });
  it('requires a safe Google reference before displaying Google-sourced reviews', () => {
    expect(
      publishedTestimonials([
        { ...base, review_source: 'google' },
        {
          ...base,
          id: 'google',
          review_source: 'google',
          source_url: 'https://www.google.com/maps?cid=11636150781021744443',
        },
      ]).map((r) => r.id),
    ).toEqual(['google']);
  });
  it.each([
    'javascript:alert(1)',
    'https://google.com.evil.test/maps/x',
    'https://user:password@www.google.com/maps/x',
    'https://evil.test/',
    'http://www.google.com/maps/x',
  ])('rejects unsafe source: %s', (value) => expect(googleReviewUrl(value)).toBeNull());
  it.each([
    ['https://share.google/TestToken_123', 'https://share.google/TestToken_123'],
    [
      'https://maps.app.goo.gl/TestToken-123?g_st=ic#fragment',
      'https://maps.app.goo.gl/TestToken-123',
    ],
    ['https://share.google/TestToken_123/', 'https://share.google/TestToken_123'],
    ['https://g.page/r/TestToken/review', 'https://g.page/r/TestToken/review'],
    [
      'https://maps.google.com/maps?q=Umiya+Florist',
      'https://maps.google.com/maps?q=Umiya+Florist',
    ],
  ])('normalizes supported Google reference %s', (value, expected) => {
    expect(googleReviewUrl(value)).toBe(expected);
    expect(
      specs.testimonials.schema.parse({ ...base, review_source: 'google', source_url: value })
        .source_url,
    ).toBe(expected);
    expect(
      publishedTestimonials([{ ...base, review_source: 'google', source_url: expected }]),
    ).toHaveLength(1);
  });
  it.each([
    'http://share.google/TestToken',
    'https://share.google.evil.test/TestToken',
    'https://maps.app.goo.gl.evil.test/TestToken',
    'https://evil.test/share.google/TestToken',
    'https://share.google@evil.test/TestToken',
    'https://user:password@share.google/TestToken',
    'https://maps.app.goo.gl:8443/TestToken',
    'https://share.google/',
    'https://maps.app.goo.gl/',
    'https://share.google/TestToken/extra',
    'https://maps.app.goo.gl/Test%2FToken',
  ])('rejects invalid Google sharing reference %s', (value) => {
    expect(googleReviewUrl(value)).toBeNull();
    expect(
      specs.testimonials.schema.safeParse({ ...base, review_source: 'google', source_url: value })
        .success,
    ).toBe(false);
    expect(
      publishedTestimonials([{ ...base, review_source: 'google', source_url: value }]),
    ).toHaveLength(0);
  });
  it('formats only valid dates in British English without manufacturing one', () => {
    expect(testimonialDate('2026-12-15')).toBe('15 December 2026');
    expect(testimonialDate('2026-02-30')).toBeNull();
    expect(testimonialDate(null)).toBeNull();
  });
  it('keeps unknown legacy ratings and dates empty', () => {
    const parsed = specs.testimonials.schema.parse(base);
    expect(parsed.rating).toBeNull();
    expect(parsed.review_date).toBeNull();
    expect(parsed.review_source).toBe('manual');
    expect(parsed.sort_order).toBe(0);
  });
  it.each([0, 6, 3.5, 'not a rating'])('rejects invalid rating %s', (rating) => {
    expect(specs.testimonials.schema.safeParse({ ...base, rating }).success).toBe(false);
  });
  it('accepts actual supplied metadata and a blank optional rating', () => {
    expect(
      specs.testimonials.schema.safeParse({
        ...base,
        rating: 4,
        review_date: '2026-12-15',
        review_source: 'google',
        source_url: 'https://www.google.com/maps?cid=11636150781021744443',
        sort_order: 2,
      }).success,
    ).toBe(true);
    expect(specs.testimonials.schema.parse({ ...base, rating: '' }).rating).toBeNull();
  });
  it('blocks publication without permission, including a truthy string', () => {
    for (const permission_confirmed of [false, 'false', 'true'])
      expect(specs.testimonials.schema.safeParse({ ...base, permission_confirmed }).success).toBe(
        false,
      );
    expect(
      specs.testimonials.schema.safeParse({ ...base, permission_confirmed: false, status: 'draft' })
        .success,
    ).toBe(true);
  });
  it('requires a Google source link and an integer display order', () => {
    expect(specs.testimonials.schema.safeParse({ ...base, review_source: 'google' }).success).toBe(
      false,
    );
    for (const sort_order of [-1, 1.5, 1000001])
      expect(specs.testimonials.schema.safeParse({ ...base, sort_order }).success).toBe(false);
  });
});
