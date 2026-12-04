import { describe, expect, it } from 'vitest';
import { occasions } from '../src/lib/occasions';
import {
  BUSINESS_PHONE_LINK,
  DEFAULT_WHATSAPP_MESSAGE,
  whatsappMessage,
  whatsappUrl,
} from '../src/lib/whatsapp';

describe('public WhatsApp enquiries', () => {
  it('uses the approved number and the exact general enquiry message', () => {
    const url = new URL(whatsappUrl());
    expect(url.origin + url.pathname).toBe('https://wa.me/919624134939');
    expect(url.searchParams.get('text')).toBe(
      'Hello Umiya Florist! I am interested in flower decoration for my upcoming event. Please share more details.',
    );
    expect(whatsappMessage(' ')).toBe(DEFAULT_WHATSAPP_MESSAGE);
    expect(BUSINESS_PHONE_LINK).toBe('tel:+919624134939');
  });
  it('keeps every existing occasion specific, including traditional decoration', () => {
    const names = [
      'Wedding Decoration',
      'Engagement Decoration',
      'Birthday Decoration',
      'Anniversary Decoration',
      'Corporate Event Decoration',
      'Traditional Decoration',
      'Home Decoration',
      'Artificial Flower Decoration',
      'Balloon Decoration',
      'Custom Event Decoration',
    ];
    occasions.forEach((occasion, i) => {
      expect(new URL(whatsappUrl(occasion)).searchParams.get('text')).toBe(
        `Hello Umiya Florist! I am interested in ${names[i]} for my upcoming event. Please share more details.`,
      );
    });
  });
  it('encodes punctuation and custom service names without creating extra URL parameters', () => {
    const url = new URL(whatsappUrl('Mehendi & Sangeet? #1'));
    expect([...url.searchParams.keys()]).toEqual(['text']);
    expect(url.hash).toBe('');
    expect(url.searchParams.get('text')).toContain('Mehendi & Sangeet? #1');
  });
});
