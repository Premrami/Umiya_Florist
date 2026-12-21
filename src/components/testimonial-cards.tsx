'use client';
import { useEffect, useId, useState } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { googleReviewUrl, testimonialDate, type Testimonial } from '@/lib/testimonials';

/** No autoplay: each page is changed only by the visitor. */
export function TestimonialCards({ reviews }: { reviews: Testimonial[] }) {
  const [pageSize, setPageSize] = useState(3);
  const [page, setPage] = useState(0);
  const id = useId();
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const tablet = window.matchMedia('(min-width: 640px)');
    const resize = () => setPageSize(desktop.matches ? 3 : tablet.matches ? 2 : 1);
    resize();
    desktop.addEventListener('change', resize);
    tablet.addEventListener('change', resize);
    return () => {
      desktop.removeEventListener('change', resize);
      tablet.removeEventListener('change', resize);
    };
  }, []);
  if (!reviews.length) return null;
  const pages = Math.ceil(reviews.length / pageSize);
  const activePage = Math.min(page, pages - 1);
  const start = activePage * pageSize;
  return (
    <div
      className="testimonial-collection"
      role="region"
      aria-label="Selected customer testimonials"
      aria-roledescription="carousel"
    >
      <div className="testimonial-cards" id={id}>
        {reviews.slice(start, start + pageSize).map((review) => {
          const date = testimonialDate(review.review_date);
          const source =
            review.review_source === 'google' ? googleReviewUrl(review.source_url) : null;
          const rating =
            Number.isInteger(review.rating) && review.rating! >= 1 && review.rating! <= 5
              ? review.rating
              : null;
          return (
            <article
              className="testimonial-card"
              key={review.id}
              aria-label={'Testimonial from ' + review.display_name}
            >
              <p className="testimonial-source">
                {source
                  ? 'Google review · shared with permission'
                  : 'Customer testimonial · collected directly'}
              </p>
              {rating != null && (
                <div
                  className="testimonial-rating"
                  role="img"
                  aria-label={`${rating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      size={16}
                      fill={star <= rating ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              )}
              <blockquote>
                <p>{review.quote}</p>
                <cite>{review.display_name}</cite>
              </blockquote>
              <div className="testimonial-meta">
                {date && <time dateTime={review.review_date!}>{date}</time>}
                {source && (
                  <a href={source} target="_blank" rel="noopener noreferrer nofollow">
                    View on Google<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {pages > 1 && (
        <div className="testimonial-navigation">
          <button
            type="button"
            aria-label="Previous testimonials"
            aria-controls={id}
            disabled={activePage === 0}
            onClick={() => setPage(activePage - 1)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <span role="status" aria-live="polite" aria-atomic="true">
            {start + 1}–{Math.min(start + pageSize, reviews.length)} of {reviews.length}{' '}
            testimonials
          </span>
          <button
            type="button"
            aria-label="Next testimonials"
            aria-controls={id}
            disabled={activePage === pages - 1}
            onClick={() => setPage(activePage + 1)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
