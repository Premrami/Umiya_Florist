'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AnalyticsRuntime,
  ANALYTICS_CONSENT_KEY,
  ANALYTICS_PREFERENCES_EVENT,
  analyticsCategories,
  analyticsPage,
  browserAnalyticsAdapter,
  setAnalyticsRuntime,
  trackAnalytics,
  type AnalyticsConsent,
} from '@/lib/analytics';
import {
  INTRO_COMPLETE_EVENT,
  introReady,
  introServerSnapshot,
  subscribeIntro,
} from '@/lib/intro-bootstrap';

const subscribeMounted = () => () => {};
const clientMounted = () => true;
const serverMounted = () => false;
function storedConsent(): AnalyticsConsent | null {
  try {
    const value = localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return value === 'accepted' || value === 'declined' ? value : null;
  } catch {
    return null;
  }
}
function subscribeConsent(update: () => void) {
  window.addEventListener('storage', update);
  return () => window.removeEventListener('storage', update);
}
function clickParameters(link: Element) {
  const category =
    link.closest('[data-analytics-category]')?.getAttribute('data-analytics-category') ||
    link.closest('.decoration-card')?.querySelector('h3')?.textContent;
  const location = link.closest('.occasion-gallery-dialog')
    ? 'gallery'
    : link.closest('footer')
      ? 'footer'
      : link.closest('.public-contact-controls')
        ? 'floating'
        : link.closest('header')
          ? 'header'
          : ['hero', 'about', 'pooja', 'decorations', 'contact'].find((id) =>
              link.closest('#' + (id === 'hero' ? 'home' : id)),
            ) || 'other';
  return {
    button_location: location,
    ...(analyticsCategories.includes(category as (typeof analyticsCategories)[number])
      ? { decoration_category: category }
      : {}),
  };
}
export function AnalyticsConsentBanner({
  production,
  measurementId,
}: {
  production: boolean;
  measurementId: string;
}) {
  const path = usePathname();
  const ready = useSyncExternalStore(subscribeIntro, introReady, introServerSnapshot);
  const runtime = useRef<AnalyticsRuntime | null>(null);
  const stored = useSyncExternalStore(subscribeConsent, storedConsent, () => null);
  const [choiceOverride, setChoice] = useState<AnalyticsConsent | null | undefined>(undefined);
  const choice = choiceOverride === undefined ? stored : choiceOverride;
  const [open, setOpen] = useState(false);
  const mounted = useSyncExternalStore(subscribeMounted, clientMounted, serverMounted);
  useEffect(() => {
    const instance =
      runtime.current ??
      new AnalyticsRuntime({ production, measurementId }, browserAnalyticsAdapter());
    runtime.current = instance;
    setAnalyticsRuntime(instance);
    instance.restore();
    instance.page();
    const preferences = () => setOpen(true);
    const storage = (event: StorageEvent) => {
      if (event.key !== ANALYTICS_CONSENT_KEY && event.key !== null) return;
      const current = instance.restore();
      if (current !== 'accepted') instance.choose('declined');
      else instance.page();
      setChoice(current);
      setOpen(current === null);
    };
    const intro = () => {
      const reason = window.__umiyaIntro?.reason;
      if (reason === 'animation-complete') trackAnalytics('intro_complete');
      if (reason === 'skip' || reason === 'escape') trackAnalytics('intro_skip');
    };
    const click = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest('a[href]');
      if (!link) return;
      try {
        const href = new URL(link.getAttribute('href') || '', window.location.origin);
        const parameters = clickParameters(link);
        if (href.protocol === 'tel:') trackAnalytics('phone_click', parameters);
        else if (href.protocol === 'mailto:') trackAnalytics('email_click', parameters);
        else if (['https:', 'http:'].includes(href.protocol)) {
          if (['wa.me', 'api.whatsapp.com', 'web.whatsapp.com'].includes(href.hostname))
            trackAnalytics('whatsapp_click', parameters);
          else if (['instagram.com', 'www.instagram.com'].includes(href.hostname))
            trackAnalytics('instagram_click', parameters);
        }
      } catch {
        /* Ignore invalid links. */
      }
    };
    window.addEventListener(ANALYTICS_PREFERENCES_EVENT, preferences);
    window.addEventListener('storage', storage);
    window.addEventListener(INTRO_COMPLETE_EVENT, intro);
    document.addEventListener('click', click, true);
    return () => {
      setAnalyticsRuntime(undefined);
      window.removeEventListener(ANALYTICS_PREFERENCES_EVENT, preferences);
      window.removeEventListener('storage', storage);
      window.removeEventListener(INTRO_COMPLETE_EVENT, intro);
      document.removeEventListener('click', click, true);
    };
  }, [production, measurementId]);
  useEffect(() => {
    runtime.current?.page();
  }, [path]);
  const publicRoute = path === '/' || path === '/privacy';
  if (!mounted || !publicRoute || !ready || (choice !== null && !open)) return null;
  const configured =
    production && /^G-[A-Z0-9]+$/.test(measurementId) && !!analyticsPage(window.location.href);
  const choose = (value: AnalyticsConsent) => {
    setChoice(value);
    setOpen(false);
    runtime.current?.choose(value);
  };
  return (
    <section className="analytics-consent" aria-labelledby="analytics-consent-title">
      <div>
        <h2 id="analytics-consent-title">Your Cookie Preferences</h2>
        <p>
          With your permission, we use Google Analytics to understand how visitors use our website.
          Your choice won’t affect your enquiry. <Link href="/privacy">Privacy Notice</Link>
        </p>
        {!configured && (
          <p className="analytics-preview-note">
            Local or preview environment: Analytics is disabled. No data is sent to Google.
          </p>
        )}
        {choice && (
          <p className="analytics-preview-note">
            Analytics is currently {choice === 'accepted' ? 'accepted' : 'declined'}. Withdrawing
            consent refreshes this page to stop Analytics.
          </p>
        )}
      </div>
      <div className="analytics-consent-actions">
        <button type="button" onClick={() => choose('accepted')}>
          Accept Analytics
        </button>
        <button type="button" onClick={() => choose('declined')}>
          Decline
        </button>
        {choice && (
          <button type="button" className="analytics-keep-choice" onClick={() => setOpen(false)}>
            Keep Current Choice
          </button>
        )}
      </div>
    </section>
  );
}
export function CookiePreferencesButton() {
  return (
    <button
      type="button"
      className="footer-cookie-preferences"
      onClick={() => window.dispatchEvent(new Event(ANALYTICS_PREFERENCES_EVENT))}
    >
      Cookie Preferences
    </button>
  );
}
