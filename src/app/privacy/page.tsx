import Link from 'next/link';
import { Website } from '@/components/website';
import { publicContent } from '@/lib/content';
import { publicPageMetadata } from '@/lib/seo';

export const revalidate = 60;
export const metadata = publicPageMetadata(
  'Privacy Notice | Umiya Florist',
  'How Umiya Florist collects, uses and stores personal information, and how to contact us about privacy.',
  '/privacy',
);

export default async function PrivacyPage() {
  const content = await publicContent();
  return (
    <Website content={content}>
      <article className="privacy-notice-copy" aria-labelledby="privacy-title">
        <Link className="privacy-home-link" href="/">
          Back to Home
        </Link>
        <h1 id="privacy-title">Privacy Notice</h1>
        <p>
          At Umiya Florist, we respect your privacy and handle your personal information
          responsibly.
        </p>
        <section aria-labelledby="privacy-information">
          <h2 id="privacy-information">Information We Collect</h2>
          <p>
            When you submit an enquiry, we may collect your name, contact number, email address,
            event details and service preferences.
          </p>
        </section>
        <section aria-labelledby="privacy-use">
          <h2 id="privacy-use">How We Use Your Information</h2>
          <p>
            We use your information to respond to enquiries, provide quotations, manage bookings and
            deliver our services.
          </p>
        </section>
        <section aria-labelledby="privacy-storage">
          <h2 id="privacy-storage">Data Storage and Third-Party Services</h2>
          <p>
            Our website uses hosting, database and communication service providers to operate its
            services. Netlify hosts the website, and Supabase provides database, file storage and
            staff authentication services.
          </p>
          <p>
            Where configured and enabled, we may use Razorpay to process payments, Resend to send
            invoice emails, and Twilio to send SMS or WhatsApp enquiry notifications to our team.
          </p>
          <p>
            When you contact us through WhatsApp, your interaction is also subject to{' '}
            <a
              href="https://www.whatsapp.com/legal/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              WhatsApp&apos;s privacy policy
            </a>
            .
          </p>
        </section>
        <section aria-labelledby="privacy-analytics">
          <h2 id="privacy-analytics">Analytics and Your Cookie Preferences</h2>
          <p>
            If you accept analytics, we use Google Analytics 4, provided by Google, to understand
            public page visits and interactions such as gallery views and enquiry actions. Google
            Analytics uses cookies and processes technical information, including browser and device
            information and your IP address when receiving requests. We do not send your name,
            contact details, enquiry contents, photograph captions or private identifiers to
            Analytics.
          </p>
          <p>
            Analytics does not load or send requests before you accept. Advertising storage,
            advertising personalisation and advertising user-data collection remain disabled. You
            can accept, decline or withdraw analytics consent through Cookie Preferences in the
            footer. We remember your choice in your browser; withdrawing consent removes Analytics
            cookies and refreshes the page to stop Analytics. Your choice does not affect enquiries
            or other essential website services.
          </p>
          <p>
            Learn how Google handles information at{' '}
            <a
              href="https://policies.google.com/technologies/partner-sites"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google’s partner-site privacy information
            </a>
            .
          </p>
        </section>
        <section aria-labelledby="privacy-retention">
          <h2 id="privacy-retention">Data Retention</h2>
          <p>
            We retain personal information only for as long as reasonably necessary to respond to
            enquiries, manage bookings and maintain required business records.
          </p>
        </section>
        <section aria-labelledby="privacy-contact">
          <h2 id="privacy-contact">Contact Us</h2>
          <p>
            For privacy-related questions or requests concerning your personal information, contact
            us:
          </p>
          <p>
            Email: <a href="mailto:umiyaflorist@gmail.com">umiyaflorist@gmail.com</a>
            <br />
            Phone: <a href="tel:+919624134939">+91 96241 34939</a>
          </p>
        </section>
      </article>
    </Website>
  );
}
