'use client';

import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { ArrowUp } from 'lucide-react';
import { WhatsAppIcon, WhatsAppLink } from './whatsapp-link';

function subscribeToScroll(update: () => void) {
  window.addEventListener('scroll', update, { passive: true });
  return () => window.removeEventListener('scroll', update);
}
const pastScrollThreshold = () => window.scrollY >= 400;
const initialScrollThreshold = () => false;

export function PublicContactControls() {
  const pathname = usePathname();
  const showBackToTop = useSyncExternalStore(
    subscribeToScroll,
    pastScrollThreshold,
    initialScrollThreshold,
  );
  if (!pathname || /^\/(admin|login|auth|api)(\/|$)/.test(pathname)) return null;
  return (
    <div className="public-contact-controls">
      {showBackToTop && (
        <button
          type="button"
          className="button back-to-top-floating"
          aria-label="Back to Top"
          title="Back to Top"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'instant'
                : 'smooth',
            })
          }
        >
          <ArrowUp size={27} aria-hidden="true" />
          <span className="whatsapp-tooltip" aria-hidden="true">
            Back to Top
          </span>
        </button>
      )}
      <WhatsAppLink
        className="button whatsapp-floating"
        aria-label="Chat with Umiya Florist"
        title="Chat with Umiya Florist"
      >
        <WhatsAppIcon width="27" height="27" />
        <span className="whatsapp-tooltip" aria-hidden="true">
          Chat with Umiya Florist
        </span>
      </WhatsAppLink>
    </div>
  );
}
