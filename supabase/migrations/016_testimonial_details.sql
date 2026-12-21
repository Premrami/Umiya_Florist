-- PROPOSAL ONLY: DO NOT APPLY UNTIL EXPLICITLY APPROVED.
-- Additive metadata only. Existing quotes, permissions, statuses, RLS and triggers are preserved.
begin;
alter table public.testimonials
  add column rating smallint,
  add column review_date date,
  add column review_source text not null default 'manual',
  add column source_url text,
  add column sort_order integer not null default 0,
  add constraint testimonials_rating_range check (rating is null or rating between 1 and 5),
  add constraint testimonials_review_source check (review_source in ('manual', 'google')),
  add constraint testimonials_source_url_length check (source_url is null or length(source_url) <= 2000),
  add constraint testimonials_google_reference check (review_source <> 'google' or
    (source_url is not null and source_url ~ '^https://((www\.)?google\.com/maps(/|\?|#|$)|maps\.google\.com/|g\.page/r/)')),
  add constraint testimonials_display_order check (sort_order between 0 and 1000000);
commit;
