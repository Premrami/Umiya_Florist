'use client';

import Image from 'next/image';
import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { occasionCoverKey, occasionGalleryHref, occasionGalleryLabel } from '@/lib/occasions';
import { WhatsAppIcon, WhatsAppLink } from './whatsapp-link';

export function DecorationCard({
  occasion,
  description,
  image,
  onOpenGallery,
  galleryOpen,
  hidden = false,
  inactive = false,
}: {
  occasion: string;
  description: string;
  image?: string;
  onOpenGallery: (occasion: string) => void;
  galleryOpen: boolean;
  hidden?: boolean;
  inactive?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const titleId = `${occasionCoverKey(occasion)}-title`;
  return (
    <article
      className={`decoration-card${galleryOpen ? ' is-gallery-open' : ''}`}
      tabIndex={0}
      aria-labelledby={titleId}
      hidden={hidden}
      inert={inactive}
      aria-hidden={inactive || undefined}
    >
      {image && !imageFailed ? (
        <Image
          className="decoration-card-image"
          fill
          src={image}
          alt={`${occasion} floral decoration`}
          sizes="(max-width: 700px) 88vw, (max-width: 1050px) 43vw, 28vw"
          loading="lazy"
          quality={
            [
              'Weddings',
              'Engagements',
              'Birthdays',
              'Anniversaries',
              'Corporate Events',
              'Home Decorations',
              'Artificial Flowers',
              'Balloon Decorations',
              'Custom Events',
            ].includes(occasion)
              ? 100
              : undefined
          }
          onError={() => setImageFailed(true)}
        />
      ) : (
        <p className="decoration-card-photo-status" role="status">
          Photo currently unavailable.
        </p>
      )}
      <div className="decoration-card-overlay" aria-hidden="true" />
      <div className="decoration-card-copy">
        <h3 id={titleId}>{occasion}</h3>
        <p className="decoration-card-description">{description}</p>
        <div className="decoration-card-details">
          <div className="decoration-card-details-inner">
            <div className="occasion-actions">
              <WhatsAppLink
                className="button occasion-inquiry-button"
                occasion={occasion}
                aria-label={`Enquire about ${occasion} on WhatsApp`}
              >
                Let’s Dream Together <WhatsAppIcon width="18" height="18" />
              </WhatsAppLink>
              <a
                className="button light occasion-gallery-button"
                href={occasionGalleryHref(occasion)}
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  event.currentTarget.focus({ preventScroll: true });
                  onOpenGallery(occasion);
                }}
              >
                {occasionGalleryLabel(occasion)} <ArrowUpRight size={18} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
