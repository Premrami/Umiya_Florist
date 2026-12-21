# Production release update — 21 December 2026

- Production database migration approved and applied successfully.
- Public-schema backup created and checksum verified.
- All 11 columns and 8 validated constraints confirmed.
- Row-level security remains enabled.
- All 356 regression tests passed.
- Local production build passed.
- No paid Google API, scraping or automatic review import.
- Do not rerun migration 016 on the existing production database.

The previous development notes below are retained for historical reference.
Their pending database approval instructions have been superseded.

---

# Local testimonials integration — database approval required

The approved Google Reviews section remains visible with no customer records. No Google API, scraping, import, review-count/rating summary or Analytics changes are introduced. Existing Google link destinations and designs are unchanged.

## Proposed database change (not applied)

Review `supabase/proposals/016_testimonial_details.sql` before approval. It adds only:

- Optional `rating` (integer 1–5) and `review_date`; existing records keep NULL, not manufactured values.
- `review_source` (`manual` by default or `google`), and optional `source_url`; Google-sourced entries require a public Google reference.
- `sort_order` (0 by default; lower numbers displayed first).

Existing customer names, quotes, publication permission and status are retained. Existing RLS policies, staff authorisation, audit triggers and published-permission check remain in place. No existing record is published or re-permissioned. No reviews are imported.

The proposal is outside the migrations directory so existing migration runners and fixture startup cannot accidentally apply it. Do not move/apply it without explicit approval. After approval, take the normal backup, move the reviewed file to `supabase/migrations/016_testimonial_details.sql`, apply it through the approved database release process and verify the new constraints plus existing permissions before deploying the matching app. Until then, do not use the new admin fields against the production database.

## Public selection and freshness

Anonymous reads require `published` plus `permission_confirmed=true`. The renderer repeats these checks and excludes missing/invalid Google references. Lower display order wins; created date and ID provide deterministic ties. Unknown ratings/dates are omitted. Direct testimonials and Google-sourced reviews have separate labels; Google entries link to their public source.

Cards appear between the approved description and the existing Google buttons. Desktop shows 3, tablet 2, mobile 1 per page. Native previous/next controls, a live range announcement and no autoplay support extra records. No quote truncation.

Existing authorised save and delete routes invalidate the public content cache. New requests/refreshes fetch the updated selection; an already-open page does not live-update without navigation/refresh.

## Verification scope

Regression tests and loopback-only fixture previews use clearly labelled test records, not customer reviews or production records. Fixture POST/PATCH/DELETE is in-memory. The new SQL proposal is not applied, including by the fixture. Database-level migration execution/constraint verification remains pending approval.

## Rollback plan for a future approved release

Revert the app deployment first. Leave additive columns in place initially to preserve any newly entered review metadata. The prior app can continue reading existing core fields. Do not drop columns or restore a full database snapshot over newer customer data. Any later schema removal requires separate backup and approval.

## Completed local checks

- Lint, TypeScript, all 329 regression tests and the production build passed.
- Browser checks against the loopback fixture: publication without permission rejected; publishing, editing, unpublishing and deleting changed the public section after refresh; deleting the last record restored the approved empty section.
- Display order verified with four labelled layout fixtures. Desktop (1440px): three cards; tablet (800px): two; mobile (390px and 320px): one. No horizontal overflow. Previous/next controls and Enter-key activation passed.
- No production records, Analytics settings or Business Profile settings changed. No migration applied, commit, push or deployment performed.
- Public preview: http://127.0.0.1:3250/#testimonials. Admin preview: http://127.0.0.1:3250/admin/testimonials. This isolated copy uses dummy local authentication and ephemeral, clearly labelled test data; it has no production credentials.

## Files in this local change

- `src/components/website.tsx`: approved Google section plus curated cards.
- `src/components/testimonial-cards.tsx`: responsive, accessible card pagination.
- `src/components/admin.tsx`: testimonial-specific form guidance and safe defaults.
- `src/app/luxury-theme.css`: scoped card layout and responsive styles.
- `src/lib/testimonials.ts`: shared publication, order, source and date handling.
- `src/lib/modules.ts`: missing testimonial fields and validation.
- `src/lib/public-content.ts`: typed testimonial metadata.
- `src/lib/content.ts`: anonymous permission-approved public selection.
- `tests/website-content.test.tsx`, `tests/testimonials.test.ts`, `tests/testimonial-cards.test.tsx`: selection, validation, no invented metadata and responsive navigation coverage.
- `tests/fixtures/studio-backend.mjs`: isolated in-memory testimonial read/delete fixture support.
- `supabase/proposals/016_testimonial_details.sql`: unapplied additive migration for approval.
- `docs/testimonials-release.md`: release notes and approval boundary.
