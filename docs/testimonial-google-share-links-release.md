# Google review sharing links — release 017 (pending)

The existing direct Google Maps and g.page links still work. The administrator can also enter HTTPS
share.google and maps.app.goo.gl token links. The validator strips tracking parameters and fragments
from short links; administrators must open the link and verify that it goes to the correct Umiya Florist
review or profile before publication. Host and token validation is not proof of the link's destination,
review authenticity or publication consent. No server-side redirect resolution, Google API, import,
scraping or billing is introduced.

## Release sequence

1. Run the unit, component and PGlite migration tests, lint, typecheck and production build in an isolated environment.
2. Back up production using the established verified-TLS backup procedure.
3. Verify migration 016 is already applied and inspect the existing testimonials_google_reference constraint.
4. After explicit approval, apply only migration 017 in a transaction. Verify the replacement constraint,
   preservation of existing customer records and row-level security. Do not rerun migration 016.
5. Deploy the matching application after the database migration succeeds. Test a real approved review
   with a correct Google sharing link; do not publish synthetic test testimonials.

Rollback: revert the application first. The widened constraint is backward compatible with original canonical
Google links. Do not restore the old constraint until any newly entered short links have been reviewed and
converted to valid direct links (without deleting customer records); leave the widened constraint in place
until a separate database rollback is approved.

## Local verification

58 focused tests passed across the URL/schema, card rendering and PGlite migration suites in an
isolated workspace. The full application regression suite, lint, typecheck and production build are
still required before release. No production data, schema or deployment was changed.
