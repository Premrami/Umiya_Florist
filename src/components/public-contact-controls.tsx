'use client';

import { usePathname } from 'next/navigation';
import { WhatsAppIcon, WhatsAppLink } from './whatsapp-link';

export function PublicContactControls() {
  const pathname = usePathname();
  if (!pathname || /^\/(admin|login|auth|api)(\/|$)/.test(pathname)) return null;
  return (
    <div className="public-contact-controls">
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
