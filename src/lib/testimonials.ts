export type Testimonial = {
  id: string;
  display_name: string;
  quote: string;
  permission_confirmed?: boolean;
  status?: string;
  rating?: number | null;
  review_date?: string | null;
  review_source?: 'manual' | 'google';
  source_url?: string | null;
  sort_order?: number;
  created_at?: string;
};

/** Only public Google references; never arbitrary links, credentials or scripts. */
export function googleReviewUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    // Google sharing URLs use one opaque token. Drop tracking parameters and fragments.
    if (url.hostname === 'share.google' || url.hostname === 'maps.app.goo.gl') {
      if (!/^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return null;
      return url.origin + url.pathname.replace(/\/$/, '');
    }
    if (
      ((url.hostname === 'www.google.com' || url.hostname === 'google.com') &&
        /^\/maps(?:\/|$)/.test(url.pathname)) ||
      url.hostname === 'maps.google.com' ||
      (url.hostname === 'g.page' && url.pathname.startsWith('/r/'))
    )
      return url.href;
  } catch {
    /* Untrusted content is not linked. */
  }
  return null;
}

export function publishedTestimonials(rows: Testimonial[]): Testimonial[] {
  return rows
    .filter(
      (row) =>
        row.status === 'published' &&
        row.permission_confirmed === true &&
        !!row.quote?.trim() &&
        !!row.display_name?.trim() &&
        (row.review_source !== 'google' || !!googleReviewUrl(row.source_url)),
    )
    .sort(
      (a, b) =>
        (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
        (a.created_at ?? '').localeCompare(b.created_at ?? '') ||
        a.id.localeCompare(b.id),
    );
}

export function testimonialDate(value: string | null | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
