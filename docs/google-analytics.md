# Umiya Florist GA4

Local implementation only. No property requests are made by local or preview builds, even after Accept Analytics.

## Required release configuration

1. In GA4, open **Admin → Data collection and modification → Data streams → the www.umiyaflorist.com web stream**. Confirm its measurement ID is `G-1QBZ4YJLR1`.
2. **Before deployment, turn Enhanced Measurement OFF for this stream.** Do not leave browser-history page views, outbound clicks, site search, form interactions, downloads or other automatic interaction detection enabled. Also inspect **Configure tag settings → Manage automatic event detection** and disable automatic detection there if present. The application controls its own page views and custom events. Google documents that history-based Enhanced Measurement page views can still fire with `send_page_view: false`; automatic outbound clicks can include full WhatsApp URLs. This dashboard prerequisite is essential to avoid duplicate events and personal information leakage. It cannot reliably be disabled using an official client-side configuration field alone.
3. Keep Google Signals, user-provided data collection and advertising personalisation disabled. Do not add Google Ads destinations, GTM containers, a second Google tag, user ID, enhanced conversions or user-provided-data settings.
4. In **Netlify → umiyaflorist → Project configuration → Environment variables → Add a variable**, set:
   - Key: `NEXT_PUBLIC_GA_MEASUREMENT_ID`
   - Value: `G-1QBZ4YJLR1`
   - Scope: include **Builds** (All scopes is acceptable; this ID is public).
   - Context: **Production only**. Leave deploy previews, branch deploys and local development unset.
5. Do not change `NEXT_PUBLIC_APP_URL`, canonical/domain settings, credentials or database configuration. Do not set Netlify's `CONTEXT` manually. The platform supplies it; `next.config.ts` captures the production eligibility into the non-secret `ANALYTICS_PRODUCTION` build constant so ISR does not depend on a build-only variable being present in Functions.
6. After local approval and the dashboard settings above, rebuild/deploy through the existing Git workflow. `NEXT_PUBLIC_` configuration is frozen into the build, so a changed value requires a new build. No deployment is performed by this work.
7. Verify first with no consent and Decline: no requests to googletagmanager.com or google-analytics.com. Then, using an approved production QA session, accept and verify a single page_view for each actual public route transition, no duplicate automatic `click` or `form_submit` events, and sanitized `dl`, `dr`, campaign and custom parameters. Do not create live enquiries without separate approval.

Official references:
- Basic Consent Mode: https://developers.google.com/tag-platform/security/guides/consent?consentmode=basic
- Manual page views: https://developers.google.com/analytics/devguides/collection/ga4/views
- Enhanced Measurement: https://support.google.com/analytics/answer/9216061

## Consent and failure behaviour

- Only `https://www.umiyaflorist.com/` and `/privacy` are eligible. All other hosts/routes, including admin, login, auth, invoices, API routes and unknown paths, are excluded by an explicit allowlist. A production Netlify build is required in addition to the hostname check.
- Before a choice or after Decline: **no Google tag loads, no Analytics commands/requests are sent**. This is Basic Consent Mode, not cookieless pre-consent measurement.
- Startup page views are disabled globally with `send_page_view: false` before SDK loading and again on the destination `config` command. Only the runtime sends manual page views; repeated effects and gallery query/hash changes do not create additional page views.
- Accept queues denied defaults first, then grants `analytics_storage` only and loads one asynchronous direct `gtag.js` tag. Advertising storage, user data and personalisation stay denied. Google Signals and ad personalisation signals are disabled.
- The consent preference (`accepted`/`declined`) uses localStorage key `umiya-analytics-consent-v1`. When storage is unavailable, the choice works in memory and must be made again on a later page load.
- Cookie Preferences appears only in the existing public footer. Accept and Decline have identical sizing, contrast and keyboard access. The banner waits for the intro to close to preserve the intro focus trap and artwork. It stays clear of the mobile navigation.
- Withdrawal immediately disables collection, drops pending SDK commands, removes readable `_ga`/`_ga_*` cookies for the host/parent domain, records Decline and reloads the current page to discard the SDK and its timers. It does not delete historical data already processed by Google. Declining before any tag load does not reload.
- A change in another browser tab is respected through the storage event. Private client navigation disables the tag and refreshes the new private page once to discard the SDK entirely; an initially private page never loads it. Authentication cookies and consent preferences are preserved. Every custom event also checks the actual current route.
- Blocked scripts, network errors, denied storage or Analytics exceptions cannot block the website, enquiries or navigation. No replay queue is kept for interactions before consent.
- No analytics script/preconnect is server-rendered. CSP adds only specific Google tag/collection hosts for a configured production build; existing authentication, redirects, frame restrictions and other security controls remain intact.

## Event catalogue

| Event | Trigger | Allowed custom parameters |
|---|---|---|
| `page_view` | Initial consenting public visit and public pathname transitions | None; fixed page title and sanitized page URL |
| `whatsapp_click` | Public WhatsApp link clicked, including selected-photo viewer | `button_location`, optional `decoration_category` |
| `generate_lead` | API response is successful **and** `received === true` | `enquiry_type` |
| `gallery_view` | Category gallery opens, including an empty gallery | `decoration_category` |
| `gallery_photo_view` | Selected photo becomes visible, including previous/next/swipe/keyboard selection | `decoration_category` |
| `phone_click` | A public telephone link is clicked | `button_location` |
| `email_click` | A public email link is clicked | `button_location` |
| `instagram_click` | A public Instagram link is clicked | `button_location` |
| `enquiry_form_open` | Customer opens an enquiry popup | `enquiry_type` |
| `intro_skip` | Existing intro controller closes for Skip or Escape | None |
| `intro_complete` | Existing controller reports animation-complete | None |

Values come from fixed allowlists. The nine categories match the existing service categories. Enquiry types are General, Pooja Flower Subscription, Event Decoration and Custom Bouquet. Locations are header, hero, about, pooja, decorations, contact, footer, gallery, floating or other. Unknown/custom values are omitted.

Queries, fragments, referrers and **all campaign values** are deliberately discarded, including UTM tags and click identifiers. This sacrifices campaign attribution to prevent accidental personal information collection. Page titles are fixed strings, never DOM/user text. The SDK receives the sanitized page context before configuration and on each manual page view/event.

No names, phone numbers, email addresses, messages, form values, captions, photo URLs, full outbound URLs, customer IDs or idempotency keys are included in commands. Google still processes standard technical/network information, as disclosed in the Privacy Notice. Lead deduplication uses the existing idempotency key in page memory only, never as an Analytics parameter. Failed/timeout requests produce no lead; a confirmed retry produces one lead for that same key. A new confirmed enquiry with a new key is a new lead. Cross-document delivery and exactly-once delivery through blockers/network failures cannot be guaranteed by browser Analytics.

Events occurring before consent are not replayed. Consequently first-visit intro events will normally be untracked because the consent banner appears after the intro. A visitor with saved consent can produce intro events in a new session. Returning-session intro bypasses, animation errors, reduced-motion bypasses and fail-open deadlines are not counted as animation completions.

Optional GA4 reporting: register event-scoped custom dimensions for `decoration_category`, `button_location`, `enquiry_type`; mark `generate_lead` as a key event. Do not create dimensions for private IDs or free text.

## Local verification

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

A build exercised with `CONTEXT=production NEXT_PUBLIC_APP_URL=https://www.umiyaflorist.com ENFORCE_CANONICAL_HOST=true NEXT_PUBLIC_GA_MEASUREMENT_ID=G-1QBZ4YJLR1 npm run build` checks the production tag/CSP configuration, but a localhost preview still cannot send data because the hostname allowlist remains enforced. Do not fake a production hostname or relax this guard for testing.

Automated tests use mocked adapters/commands and mocked enquiry responses; they never load Google's SDK or send live enquiries. Test coverage includes consent, withdrawal, returning preferences, route/host exclusions, navigation duplicates, payload allowlists, retry keys, successful/failed responses, contact events, gallery views and intro reasons. Local browser review validates the real banner, footer preferences and responsive layout; its visible local-only notice confirms tracking is disabled.

## Modified files

- `.env.example` — public ID configuration example.
- `next.config.ts` — build-time production gate and scoped GA CSP permissions.
- `src/app/layout.tsx` — mounts consent controls without server-rendering a Google script.
- `src/app/analytics-consent.css` — isolated, responsive consent-banner styling.
- `src/app/privacy/page.tsx` — consent and Google Analytics disclosure.
- `src/components/analytics-consent.tsx` — preference UI, safe contact-link events and existing intro event listener.
- `src/components/website.tsx` — footer preferences, popup-open event and backend-confirmed lead hook.
- `src/components/occasion-gallery.tsx` — category and selected-photo impression hooks.
- `src/lib/analytics.ts` — production/route guards, consent runtime, payload allowlists and page/lead deduplication.
- `tests/analytics.test.ts` — mocked runtime, payload, privacy and route tests.
- `tests/analytics-ui.test.tsx` — consent controls, event hooks and mocked enquiry outcomes.
- `tests/privacy-notice.test.tsx` — verifies the approved Analytics disclosure.
- `docs/google-analytics.md` — setup, events, testing and release prerequisites.

## Local results — 14 December 2026

Lint, TypeScript, all 278 regression tests and the production-mode build passed. The build was exercised with the approved production origin and GA ID through command-local environment values; saved environment files were not changed. The initial build correctly rejected a conflicting local-origin override before the command-local production values were provided.

The production-build preview is `http://127.0.0.1:3245/privacy`. Open Cookie Preferences in its footer to review the banner again. Desktop 1440px and mobile 390px/320px layouts were checked, including equal Accept/Decline controls, clearance above the mobile dock, saved preferences and zero Google scripts after acceptance on localhost. The fresh production preview had no browser console or hydration errors; an older development server had stale markup during iterative editing and was not used for final verification.

No Google SDK requests or test events were sent to the live property. No production enquiries or database writes were made. Production ingestion, GA dashboard configuration and real SDK network payloads remain to be verified after explicit release approval. The automated Google-command payloads and enquiry responses are mocked.

## Startup duplicate correction — local verification

The runtime now queues global `send_page_view: false` before loading the SDK, while retaining destination-level suppression and manual page-view deduplication. A comparison used the unchanged and corrected runtimes with the same unmodified published Version 2 Google SDK. Collection APIs were intercepted into a loopback-only sink, with CSP blocking external collection; no diagnostic events were sent to the live property. Diagnostic cookies used local settings, and an injected URL adapter exercised production/public and private route guards without relaxing the application hostname checks.

Initial homepage page views fell from 2 to 1. On desktop and at 390px, the sequence initial homepage → privacy → back → forward → refresh produced exactly five page views. Repeated effects and gallery query changes added no views. Gallery, photo and WhatsApp actions each produced one expected custom event. Mocked successful enquiry plus retry produced one lead; failed/unconfirmed responses produced none. Consent rejection/withdrawal and admin/login/auth/API exclusions passed.

Complete query strings and batched POST bodies (including 444-byte and 546-byte batches) were inspected. Only decoration category, button location and enquiry type appeared as custom fields; synthetic captions, email values, private IDs, enquiry keys and sensitive URLs were absent. Standard GA anonymous client/session identifiers, technical fields and automatic user engagement remain normal SDK behaviour.

Lint, TypeScript, all 280 tests (38 files), production build and diff whitespace checks passed. Only the runtime, its regression tests and this documentation changed. Production ingestion remains a post-deployment verification task requiring release approval; no commit, push, deployment or Google configuration change was performed.

## Current gallery readiness

A mounted gallery subscribes to Analytics readiness. It records `gallery_view` once only after consent, production/public-route eligibility and the single SDK loader's successful load callback. This handles direct gallery URLs and galleries already open when consent is granted. The subscription is removed on close; it never retains historical views for later replay. Photo navigation does not create another gallery impression, while closing and reopening creates a new current view. Strict Mode effect reattachment retains the recorded-view ref. Parameters remain limited to the allowlisted category and sanitised page fields; photograph URLs and captions are never included.

`tests/gallery-analytics-readiness.test.tsx` exercises the real gallery component and runtime together using a controlled SDK adapter (no Google collection requests), including delayed runtime registration, acceptance, delayed/failed SDK loads, close/reopen, photo navigation, all nine categories, private routes and localhost. Production collection must be verified only after deployment approval.
