import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Website } from '../src/components/website';
import type { PublicContent } from '../src/lib/public-content';

const content: PublicContent = {
  preview: false,
  sections: {},
  settings: { phone: '+919624134939' },
  catalog: [],
  portfolio: [],
  testimonials: [],
  services: [],
  social: [],
  faqs: [],
};

describe('public testimonials and business contact details', () => {
  it('keeps Google review links visible without manual testimonials', () => {
    const html = renderToStaticMarkup(<Website content={content} />);
    expect(html).toContain('id="testimonials"');
    expect(html).toContain('href="#testimonials"');
    expect(html).not.toContain('Customer reflections appear here after approval.');
    expect(html).toContain('data-google-place-id="ChIJMa4uAKGDXjkRO22v_3vpe6E"');
    expect(html).toContain('href="https://www.google.com/maps?cid=11636150781021744443"');
    expect(html).toContain('href="https://g.page/r/CTttr_976XuhEBM/review"');
    expect(html).toContain('Read Reviews on Google');
    expect(html).toContain('Write a Review');
    const reviews = html.split('id="testimonials"')[1].split('</section>')[0];
    expect(reviews).not.toContain('<blockquote');
    expect(reviews.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
  });
  it('renders an approved testimonial and its navigation links when published content arrives', () => {
    // Test fixture only: no testimonial is written to the website or database.
    const html = renderToStaticMarkup(
      <Website
        content={{
          ...content,
          testimonials: [
            {
              id: 'test-only-review',
              display_name: 'Test reviewer',
              quote: 'Test-only published review fixture.',
              status: 'published',
              permission_confirmed: true,
            },
          ],
        }}
      />,
    );
    expect(html).toContain('id="testimonials"');
    expect(html).toContain('href="#testimonials"');
    expect(html).toContain('Test-only published review fixture.');
    expect(html).toContain('Test reviewer');
    const footer = html.split('<footer>')[1].split('</footer>')[0];
    const explore = footer.split('<p class="footer-link-title">Explore</p>')[1].split('</div>')[0];
    expect([...explore.matchAll(/href="([^"]+)"/g)].map((match) => match[1])).toEqual([
      '#home',
      '#about',
      '#testimonials',
      '#contact',
    ]);
    expect(footer).not.toContain('href="/login"');
  });
  it('does not display drafts or incomplete testimonial records', () => {
    const html = renderToStaticMarkup(
      <Website
        content={{
          ...content,
          testimonials: [
            {
              id: 'draft-test',
              quote: 'Unpublished test fixture.',
              display_name: 'Test reviewer',
              status: 'draft',
            },
            { id: 'empty-test', quote: '  ', display_name: 'Test reviewer', status: 'published' },
          ],
        }}
      />,
    );
    expect(html).toContain('id="testimonials"');
    expect(html).toContain('href="#testimonials"');
    expect(html).not.toContain('Unpublished test fixture.');
  });
  it('keeps contact details in the footer and only WhatsApp in the Contact section', () => {
    const html = renderToStaticMarkup(<Website content={content} />);
    const contact = html.split('<section id="contact"')[1].split('</section>')[0];
    const footer = html.split('<footer>')[1].split('</footer>')[0];
    expect(footer).toContain('href="tel:+919624134939"');
    expect(footer).toContain('href="mailto:umiyaflorist@gmail.com"');
    expect(footer).toContain('href="https://www.instagram.com/_umiyaflorist/"');
    expect(contact).toContain('https://wa.me/919624134939?text=');
    for (const icon of ['map-pin', 'phone', 'mail', 'instagram']) {
      expect(contact).not.toContain('lucide-' + icon);
      expect(footer).toContain('lucide-' + icon);
    }
    for (const detail of ['AHMEDABAD, GUJARAT', 'mailto:', 'tel:', 'https://www.instagram.com/'])
      expect(contact).not.toContain(detail);
    expect(contact.match(/contact-whatsapp-link/g)).toHaveLength(1);
  });
});
