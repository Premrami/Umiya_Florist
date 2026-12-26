-- PROPOSAL ONLY: apply to production only after backup, rehearsal and explicit approval.
-- Widen only the existing Google link constraint; retain all other checks, RLS and data.
begin;
alter table public.testimonials
  drop constraint testimonials_google_reference,
  add constraint testimonials_google_reference check (review_source <> 'google' or
    (source_url is not null and (
      source_url ~ '^https://((www\.)?google\.com/maps(/|\?|#|$)|maps\.google\.com/|g\.page/r/)' or
      source_url ~ '^https://(share\.google|maps\.app\.goo\.gl)/[A-Za-z0-9_-]+$'
    )));
commit;
