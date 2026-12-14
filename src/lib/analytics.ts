// Strict allowlists: never pass arbitrary text, URLs, form data or identifiers to GA.
export const ANALYTICS_CONSENT_KEY = 'umiya-analytics-consent-v1';
export const ANALYTICS_PREFERENCES_EVENT = 'umiya:cookie-preferences';
export type AnalyticsConsent = 'accepted' | 'declined';
export type AnalyticsEvent =
  | 'whatsapp_click'
  | 'generate_lead'
  | 'gallery_view'
  | 'gallery_photo_view'
  | 'phone_click'
  | 'email_click'
  | 'instagram_click'
  | 'enquiry_form_open'
  | 'intro_skip'
  | 'intro_complete';
export const analyticsCategories = [
  'Weddings',
  'Engagements',
  'Birthdays',
  'Anniversaries',
  'Corporate Events',
  'Home Decorations',
  'Artificial Flowers',
  'Balloon Decorations',
  'Custom Events',
] as const;
const enquiryTypes = [
  'General',
  'Pooja Flower Subscription',
  'Event Decoration',
  'Custom Bouquet',
] as const;
const locations = [
  'header',
  'hero',
  'about',
  'pooja',
  'decorations',
  'contact',
  'footer',
  'gallery',
  'floating',
  'other',
] as const;
const publicPages: Record<string, string> = {
  '/': 'Umiya Florist | Wedding & Event Flower Decoration',
  '/privacy': 'Privacy Notice | Umiya Florist',
};
export function analyticsPage(input: string) {
  try {
    const url = new URL(input);
    if (url.origin !== 'https://www.umiyaflorist.com' || !(url.pathname in publicPages)) return;
    return {
      page_location: url.origin + url.pathname,
      page_title: publicPages[url.pathname],
      page_referrer: '',
    };
  } catch {
    return;
  }
}
export function safeAnalyticsParameters(input: Record<string, unknown> = {}) {
  const safe: Record<string, string> = {};
  if (
    analyticsCategories.includes(input.decoration_category as (typeof analyticsCategories)[number])
  )
    safe.decoration_category = String(input.decoration_category);
  if (locations.includes(input.button_location as (typeof locations)[number]))
    safe.button_location = String(input.button_location);
  if (enquiryTypes.includes(input.enquiry_type as (typeof enquiryTypes)[number]))
    safe.enquiry_type = String(input.enquiry_type);
  return safe;
}
const events = new Set<AnalyticsEvent>([
  'whatsapp_click',
  'generate_lead',
  'gallery_view',
  'gallery_photo_view',
  'phone_click',
  'email_click',
  'instagram_click',
  'enquiry_form_open',
  'intro_skip',
  'intro_complete',
]);
const denied = {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
};
type Command = (...args: unknown[]) => void;
export interface AnalyticsAdapter {
  url: () => string;
  readConsent: () => string | null;
  saveConsent: (value: AnalyticsConsent) => void;
  command: Command;
  load: (id: string, failed: () => void, ready: () => void) => void;
  stop: (id: string) => void;
  enable: (id: string) => void;
  clearCookies: () => void;
  reload: () => void;
}
export class AnalyticsRuntime {
  private consent: AnalyticsConsent | null = null;
  private started = false;
  private configured = false;
  private sdkReady = false;
  private paused = false;
  private lastPage = '';
  // Keys are held locally in memory only, NEVER included in an analytics command.
  private leads = new Set<string>();
  constructor(
    private config: { production: boolean; measurementId: string },
    private adapter: AnalyticsAdapter,
  ) {}
  private eligible() {
    return (
      this.config.production &&
      /^G-[A-Z0-9]+$/.test(this.config.measurementId) &&
      !!analyticsPage(this.adapter.url())
    );
  }
  restore() {
    try {
      const value = this.adapter.readConsent();
      this.consent = value === 'accepted' || value === 'declined' ? value : null;
    } catch {
      this.consent = null;
    }
    return this.consent;
  }
  choose(value: AnalyticsConsent) {
    this.consent = value;
    try {
      this.adapter.saveConsent(value);
    } catch {
      /* Memory-only choice when storage is unavailable. */
    }
    try {
      if (value === 'declined') {
        this.stop(true);
        this.adapter.clearCookies();
        // Destroy the loaded SDK and its timers; a declined page never reloads the tag.
        if (this.started) this.adapter.reload();
      } else this.page();
    } catch {
      /* Analytics must never affect the website. */
    }
  }
  private stop(withdrawal = false) {
    this.adapter.stop(this.config.measurementId);
    if (this.started && withdrawal) this.adapter.command('consent', 'update', denied);
    this.paused = true;
    this.lastPage = '';
  }
  page() {
    try {
      if (!this.eligible()) {
        if (this.started && !this.paused) {
          this.stop();
          // A loaded SDK cannot be unloaded from JavaScript. A clean private document
          // removes its timers without changing authentication or consent preferences.
          this.adapter.reload();
        }
        return;
      }
      if (this.consent !== 'accepted') return;
      const page = analyticsPage(this.adapter.url())!;
      const id = this.config.measurementId;
      if (!this.started) {
        this.started = true;
        this.adapter.command('consent', 'default', denied);
        this.adapter.command('set', {
          ...page,
          // Suppress SDK startup views as well as configuration-triggered views.
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          ads_data_redaction: true,
          url_passthrough: false,
        });
        this.adapter.command('consent', 'update', { ...denied, analytics_storage: 'granted' });
        this.adapter.command('js', new Date());
        this.adapter.command('config', id, {
          ...page,
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          cookie_domain: 'www.umiyaflorist.com',
          cookie_flags: 'SameSite=Lax;Secure',
          ignore_referrer: true,
          campaign_source: '',
          campaign_medium: '',
          campaign_name: '',
          campaign_id: '',
          campaign_term: '',
          campaign_content: '',
        });
        this.configured = true;
        this.adapter.enable(id);
        this.adapter.load(
          id,
          () => {
            this.adapter.stop(id);
            this.configured = false;
            this.sdkReady = false;
          },
          () => {
            this.sdkReady = true;
            notifyAnalyticsReady();
          },
        );
      } else if (this.paused) {
        this.adapter.enable(id);
        this.adapter.command('consent', 'update', { ...denied, analytics_storage: 'granted' });
      }
      this.paused = false;
      if (!this.configured || this.lastPage === page.page_location) return;
      this.adapter.command('set', page);
      this.adapter.command('event', 'page_view', { ...page, send_to: id });
      this.lastPage = page.page_location;
      notifyAnalyticsReady();
    } catch {
      /* Script blocking, browser restrictions and tag failures are non-fatal. */
    }
  }
  event(name: AnalyticsEvent, parameters: Record<string, unknown> = {}) {
    try {
      if (
        !events.has(name) ||
        !this.eligible() ||
        this.consent !== 'accepted' ||
        !this.configured ||
        this.paused
      )
        return false;
      this.adapter.command('event', name, {
        ...safeAnalyticsParameters(parameters),
        ...analyticsPage(this.adapter.url()),
        send_to: this.config.measurementId,
      });
      return true;
    } catch {
      return false;
    }
  }
  galleryView(category: string) {
    if (
      !this.sdkReady ||
      !analyticsCategories.includes(category as (typeof analyticsCategories)[number])
    )
      return false;
    return this.event('gallery_view', { decoration_category: category });
  }
  lead(key: string, type: string) {
    if (!key || this.leads.has(key)) return;
    // Record even without consent: accepting later must not replay a past enquiry.
    this.leads.add(key);
    this.event('generate_lead', { enquiry_type: type });
  }
}
let active: AnalyticsRuntime | undefined;
// Only mounted/current views subscribe. This is not a queue of pre-consent events.
const readinessListeners = new Set<() => void>();
function notifyAnalyticsReady() {
  for (const listener of readinessListeners) {
    try {
      listener();
    } catch {
      /* Analytics must never affect the gallery. */
    }
  }
}
export function subscribeAnalyticsReady(listener: () => void) {
  readinessListeners.add(listener);
  listener();
  return () => {
    readinessListeners.delete(listener);
  };
}
export function trackGalleryView(category: string) {
  return active?.galleryView(category) ?? false;
}
export function setAnalyticsRuntime(runtime: AnalyticsRuntime | undefined) {
  active = runtime;
  notifyAnalyticsReady();
}
export function trackAnalytics(name: AnalyticsEvent, parameters: Record<string, unknown> = {}) {
  active?.event(name, parameters);
}
export function trackConfirmedEnquiry(key: string, type: string) {
  active?.lead(key, type);
}
export function openCookiePreferences() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ANALYTICS_PREFERENCES_EVENT));
}
export function browserAnalyticsAdapter(): AnalyticsAdapter {
  const globals = window as unknown as Record<string, unknown>;
  let script: HTMLScriptElement | undefined;
  const command: Command = function () {
    const queue = (globals.dataLayer ??= []) as unknown[];
    // Google’s command queue requires an Arguments object, rather than a dataLayer event object.
    // eslint-disable-next-line prefer-rest-params
    queue.push(arguments);
  };
  return {
    url: () => window.location.href,
    readConsent: () => localStorage.getItem(ANALYTICS_CONSENT_KEY),
    saveConsent: (value) => localStorage.setItem(ANALYTICS_CONSENT_KEY, value),
    command,
    enable: (id) => {
      globals['ga-disable-' + id] = false;
    },
    load: (id, failed, ready) => {
      if (document.getElementById('umiya-ga4')) return;
      globals.gtag = command;
      script = document.createElement('script');
      script.id = 'umiya-ga4';
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
      script.onerror = failed;
      script.onload = ready;
      document.head.appendChild(script);
    },
    stop: (id) => {
      globals['ga-disable-' + id] = true;
      script?.remove();
      // Drop any commands still waiting for an asynchronous SDK download.
      if (Array.isArray(globals.dataLayer)) globals.dataLayer.length = 0;
    },
    clearCookies: () => {
      for (const cookie of document.cookie.split(';')) {
        const name = cookie.split('=')[0].trim();
        if (!/^_ga(?:_|$)/.test(name)) continue;
        for (const domain of ['', '; Domain=www.umiyaflorist.com', '; Domain=.umiyaflorist.com'])
          document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax; Secure${domain}`;
      }
    },
    reload: () => window.location.reload(),
  };
}
