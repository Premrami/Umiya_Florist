'use client';
import { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import { galleryEnquiry } from '@/lib/gallery-enquiry';
import { WhatsAppIcon } from './whatsapp-link';

const maxShareBytes = 20 * 1024 * 1024;
const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};
export function GalleryPhotoEnquiry({
  occasion,
  source,
  title,
}: {
  occasion: string;
  source: string;
  title: string;
}) {
  const enquiry = galleryEnquiry(occasion, source, title);
  const reference = enquiry?.reference;
  const [prepared, setPrepared] = useState<{ reference: string; file: File } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!reference || !navigator.share || !navigator.canShare) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let active = true;
    // Prepare before the click: waiting for a download in the click handler can lose
    // the transient user activation required by iOS and other share implementations.
    void (async () => {
      try {
        const response = await fetch(reference, {
          signal: controller.signal,
          credentials: 'omit',
          mode: 'cors',
          redirect: 'error',
        });
        const mime = response.headers.get('content-type')?.split(';')[0].trim() || '';
        if (
          !response.ok ||
          !extensions[mime] ||
          Number(response.headers.get('content-length')) > maxShareBytes
        )
          return;
        const blob = await response.blob();
        if (!blob.size || blob.size > maxShareBytes) return;
        const file = new File([blob], `umiya-florist-design.${extensions[mime]}`, { type: mime });
        if (active && navigator.canShare({ files: [file] })) setPrepared({ reference, file });
      } catch {
        // CORS, file-type and network failures leave the WhatsApp reference available.
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [reference]);
  if (!enquiry)
    return (
      <p className="gallery-share-note">
        This photo’s public reference is unavailable. Please try another photograph.
      </p>
    );
  const file = prepared && prepared.reference === reference ? prepared.file : null;
  const share = async () => {
    if (!file || sharing) return;
    setSharing(true);
    setError('');
    try {
      // No await before share: this is directly triggered by the user's click.
      await navigator.share({
        files: [file],
        title: `${occasion} — Umiya Florist`,
        text: enquiry.text,
      });
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError'))
        setError(
          'Photo sharing is unavailable. Use Enquire on WhatsApp to send this design’s link.',
        );
    } finally {
      setSharing(false);
    }
  };
  return (
    <div className="gallery-photo-actions">
      <div className="gallery-enquiry-buttons">
        <a
          className="button gallery-enquiry"
          href={enquiry.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Enquire about ${occasion} on WhatsApp`}
        >
          <WhatsAppIcon width={18} height={18} /> Enquire on WhatsApp
        </a>
        {file && (
          <button className="gallery-share-photo" type="button" disabled={sharing} onClick={share}>
            <Share2 size={17} aria-hidden="true" /> {sharing ? 'Opening Share…' : 'Share Photo'}
          </button>
        )}
      </div>
      <p className="gallery-share-note" aria-live="polite">
        {error ||
          (file
            ? 'Share Photo opens your device’s share sheet; choose the app and recipient.'
            : 'WhatsApp enquiry includes a link to this photograph.')}
      </p>
    </div>
  );
}
