import { readFileSync } from 'node:fs';
import { publicSiteOrigin, isPreviewDeployment } from '../src/lib/public-origin.mjs';

/** Fail rather than publish stale canonicals or break same-origin forms.
 * @param {Record<string, string | undefined>} [environment]
 */
export function assertProductionOrigin(environment = process.env) {
  if (environment.NODE_ENV !== 'production' || isPreviewDeployment(environment)) return;
  const configuration = readFileSync(new URL('../.env.production', import.meta.url), 'utf8');
  const expected = configuration.match(/^NEXT_PUBLIC_APP_URL=(.+)$/m)?.[1].trim();
  if (
    !publicSiteOrigin(expected) ||
    environment.NEXT_PUBLIC_APP_URL !== expected ||
    environment.ENFORCE_CANONICAL_HOST !== 'true'
  ) {
    throw new Error(
      'Production URL configuration mismatch. Set NEXT_PUBLIC_APP_URL to the exact origin in .env.production (no trailing slash) and ENFORCE_CANONICAL_HOST=true. Check .env.local and hosting environment overrides. Preview deployments are exempt.',
    );
  }
}
