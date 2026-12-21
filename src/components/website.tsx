'use client';
import Image from 'next/image';
import { TestimonialCards } from './testimonial-cards';
import { publishedTestimonials } from '@/lib/testimonials';
import { CookiePreferencesButton } from './analytics-consent';
import { trackAnalytics, trackConfirmedEnquiry } from '@/lib/analytics';
import { DecorationCard } from './decoration-card';
import { DecorationGrid } from './decoration-grid';
import { ServiceMarquee } from './service-marquee';
import { FormInput } from './form-input';
import { INQUIRY_EMAIL_ERROR, optionalInquiryEmailSchema } from '@/lib/email-validation';
import { WhatsAppIcon, WhatsAppLink } from './whatsapp-link';
import { BUSINESS_PHONE_LINK } from '@/lib/whatsapp';
import { DetailJourney } from './detail-journey';
import { InquirySuccess } from './inquiry-success';
import { OccasionGallery } from './occasion-gallery';
import { occasionPhotoDetails } from '@/lib/gallery-photo-details';
import {
  occasions,
  findOccasionService,
  occasionCoverKey,
  decorationServiceDescriptions,
} from '@/lib/occasions';
import { formattedAddress } from '@/lib/business-details';
import Link from 'next/link';
import { MobileDock } from './mobile-dock';
import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  House,
  BookOpen,
  Sprout,
  ArrowUpRight,
  Flower2,
  Menu,
  X,
  MoveRight,
  MapPin,
  Phone,
  Mail,
  Instagram,
} from 'lucide-react';
import { EntranceReadyContext } from './entrance-context';
import { photos, type PublicContent } from '@/lib/public-content';
const navigationItems = [
  ['Home', 'home'],
  ['About', 'about'],
  ['Pooja Flowers', 'pooja'],
  ['Decorations', 'decorations'],
  ['Testimonials', 'testimonials'],
  ['Contact', 'contact'],
];
function Botanical() {
  return (
    <svg className="botanical" viewBox="0 0 80 90" aria-hidden="true" focusable="false">
      <path className="stem" pathLength="1" d="M72 88 C49 76 39 55 40 28" />
      <g transform="translate(48 66) rotate(-48)">
        <path className="leaf" d="M0 0 C-14 0 -20 -10 -19 -16 C-7 -17 0 -9 0 0Z" />
      </g>
      <g transform="translate(41 51) rotate(18)">
        <path className="leaf" d="M0 0 C13 0 21 -10 20 -16 C8 -16 1 -8 0 0Z" />
      </g>
      <g transform="translate(40 28)">
        <g className="blossom">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <g key={angle} transform={`rotate(${angle})`}>
              <path
                className="petal"
                d="M0 1 C-5 -3 -8 -12 -6 -18 C-4 -24 4 -24 6 -18 C8 -12 5 -3 0 1Z"
              />
            </g>
          ))}
          <circle className="flower-center" r="5" />
        </g>
      </g>
    </svg>
  );
}
function Brand({
  name = 'Umiya Florist',
  logo,
  priority = false,
  footer = false,
  href = '#home',
}: {
  name?: string;
  logo?: string;
  priority?: boolean;
  footer?: boolean;
  href?: string;
}) {
  const readableTagline = !logo || logo === '/images/umiya-florist-logo.webp';
  const image = (
    <Image
      className="brand-logo"
      quality={100}
      src={logo || '/images/umiya-florist-logo.webp'}
      width={1430}
      height={370}
      alt={`${name} — Flowers for every occasion`}
      loading={priority ? 'eager' : 'lazy'}
      sizes={priority ? '(max-width: 459px) 190px, (max-width: 1250px) 205px, 220px' : '260px'}
    />
  );
  return (
    <a className="wordmark" href={href} aria-label={`${name} — Home`}>
      {readableTagline ? (
        <span className={`brand-lockup${footer ? ' footer-brand-lockup' : ''}`}>
          <span className="brand-image">{image}</span>
          <span className="brand-tagline" aria-hidden="true">
            Flowers for Every Occasion
          </span>
        </span>
      ) : (
        image
      )}
    </a>
  );
}

function Modal({
  children,
  title,
  onClose,
  className = 'inquiry-dialog',
  dismissOnBackdrop = false,
}: {
  children: React.ReactNode;
  title: string;
  onClose: () => void;
  className?: string;
  dismissOnBackdrop?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);
  const isBackdrop = (
    event: React.MouseEvent<HTMLDialogElement> | React.PointerEvent<HTMLDialogElement>,
  ) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return (
      event.target === event.currentTarget &&
      (event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom)
    );
  };
  useEffect(() => {
    const dialog = ref.current;
    const priorOverflow = document.body.style.overflow;
    const priorFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    dialog?.showModal();
    return () => {
      document.body.style.overflow = priorOverflow;
      if (priorFocus?.isConnected) priorFocus.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onClose={onClose}
      onPointerDown={(event) => {
        startedOnBackdrop.current = dismissOnBackdrop && isBackdrop(event);
      }}
      onClick={(event) => {
        const dismiss = dismissOnBackdrop && startedOnBackdrop.current && isBackdrop(event);
        startedOnBackdrop.current = false;
        if (dismiss) event.currentTarget.close();
      }}
    >
      <button
        className="dialog-close"
        aria-label="Close dialog"
        onClick={() => ref.current?.close()}
      >
        <X />
      </button>
      {children}
    </dialog>
  );
}
export function Website({
  content: c,
  children,
}: {
  content: PublicContent;
  children?: React.ReactNode;
}) {
  const secondaryPage = children !== undefined;
  const homeHref = (id: string) => `${secondaryPage ? '/' : ''}#${id}`;
  const testimonials = publishedTestimonials(c.testimonials);
  const nav = navigationItems;
  const contactInstagram =
    c.settings.instagram?.trim() || 'https://www.instagram.com/_umiyaflorist/';
  const entranceReady = useContext(EntranceReadyContext);
  const [activeSection, setActiveSection] = useState(secondaryPage ? '' : 'home');
  useEffect(() => {
    if (!entranceReady || secondaryPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      { rootMargin: '-15% 0px -55% 0px' },
    );
    document.querySelectorAll('main > section[id]').forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [entranceReady, secondaryPage]);
  const root = useRef<HTMLDivElement>(null),
    [menu, setMenu] = useState(false),
    [inquiry, setInquiry] = useState(''),
    [occasionAlbum, setOccasionAlbum] = useState<string | null>(null),
    [allDecorations, setAllDecorations] = useState(false);
  useEffect(() => {
    if (!entranceReady || secondaryPage) return;
    const requested = new URLSearchParams(window.location.search).get('decoration-gallery');
    if (
      !requested ||
      !occasions.some((occasion) => occasion === requested && occasion !== 'Religious Ceremonies')
    )
      return;
    // Resolve shared gallery links after hydration without changing prerendered card content.
    const frame = requestAnimationFrame(() => {
      setOccasionAlbum(requested);
      if (occasions.indexOf(requested as (typeof occasions)[number]) > 2) setAllDecorations(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [entranceReady, secondaryPage]);
  const hero = c.sections.hero ?? {},
    about = c.sections.about ?? {},
    pooja = c.sections.pooja ?? {},
    contact = c.sections.contact ?? {};
  useEffect(() => {
    if (!entranceReady || secondaryPage) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false;
    let generation = 0;
    let cleanup: (() => void) | undefined;
    const sync = async () => {
      const current = ++generation;
      cleanup?.();
      cleanup = undefined;
      if (preference.matches) return;
      const { startWebsiteMotion } = await import('./website-motion');
      if (!disposed && current === generation && !preference.matches)
        cleanup = startWebsiteMotion(root);
    };
    const refresh = () => {
      void sync().catch(() => {
        /* Native navigation and readable content remain available. */
      });
    };
    refresh();
    preference.addEventListener('change', refresh);
    return () => {
      disposed = true;
      generation++;
      preference.removeEventListener('change', refresh);
      cleanup?.();
    };
  }, [entranceReady, secondaryPage]);
  const open = (type: string) => {
    trackAnalytics('enquiry_form_open', { enquiry_type: type });
    setInquiry(type);
  };
  const occasionCovers = useMemo(() => {
    const defaults: Record<string, string> = {
      Weddings: photos.weddingCard,
      Engagements: photos.engagementCard,
      Birthdays: photos.birthdayCard,
      Anniversaries: photos.anniversaryCard,
      'Corporate Events': photos.corporateCard,
      'Home Decorations': photos.homeCard,
      'Artificial Flowers': photos.artificialCard,
      'Balloon Decorations': photos.balloonCard,
      'Custom Events': photos.customEventsCard,
    };
    return Object.fromEntries(
      occasions
        .filter((occasion) => occasion !== 'Religious Ceremonies')
        .map((occasion) => {
          const cover = c.sections[occasionCoverKey(occasion)]?.image_url;
          const fallback = defaults[occasion];
          return [
            occasion,
            fallback &&
            (!cover ||
              cover === photos.wedding ||
              (occasion === 'Weddings' && cover === photos.weddingBanner) ||
              (occasion === 'Engagements' && cover === photos.engagementBanner) ||
              (occasion === 'Birthdays' && cover === photos.birthdayBanner) ||
              (occasion === 'Anniversaries' && cover === photos.anniversaryBanner) ||
              (occasion === 'Corporate Events' && cover === photos.corporateBanner) ||
              (occasion === 'Home Decorations' && cover === photos.homeBanner) ||
              (occasion === 'Artificial Flowers' && cover === photos.artificialBanner) ||
              (occasion === 'Balloon Decorations' && cover === photos.balloonBanner))
              ? fallback
              : cover || findOccasionService(c.services, occasion)?.image_url || photos.wedding,
          ];
        }),
    );
  }, [c.sections, c.services]);
  const albumEntries = occasionAlbum
    ? occasionPhotoDetails(c.services, c.sections, occasionAlbum)
    : [];
  const decorationCards = occasions
    .filter((occasion) => occasion !== 'Religious Ceremonies')
    .map((occasion) => (
      <DecorationCard
        key={`${occasion}:${occasionCovers[occasion]}`}
        occasion={occasion}
        image={occasionCovers[occasion]}
        description={decorationServiceDescriptions[occasion]}
        onOpenGallery={setOccasionAlbum}
        galleryOpen={occasionAlbum === occasion}
      />
    ));
  return (
    <div className={`website${secondaryPage ? ' privacy-website' : ''}`} ref={root}>
      {c.preview && (
        <div className="preview-bar">
          DESIGN PREVIEW
          <span>
            {' '}
            · {c.previewLabel || 'Reference photography & collections · Backend setup pending'}
          </span>
          <Link href="/login">
            Owner access <ArrowUpRight size={12} />
          </Link>
        </div>
      )}
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="reading-progress" aria-hidden="true">
          <span />
        </div>
        <Brand name={c.settings.name} logo={c.settings.logo_url} href={homeHref('home')} priority />
        <nav aria-label="Main navigation">
          {nav.map(([n, id]) => (
            <a
              key={id}
              href={homeHref(id)}
              aria-current={activeSection === id ? 'location' : undefined}
            >
              {n}
            </a>
          ))}
        </nav>
        <a
          className="header-contact header-contact-standard"
          href={homeHref('contact')}
          aria-current={activeSection === 'contact' ? 'location' : undefined}
        >
          <span className="contact-label-desktop">Let’s Talk Flowers</span>
          <span className="contact-label-mobile">Contact</span>
          <span className="contact-label-tablet">Let’s Talk Flowers</span>
          <ArrowUpRight size={17} />
        </a>
        <WhatsAppLink
          className="header-contact header-whatsapp-mobile"
          aria-label="WhatsApp enquiry"
        >
          WhatsApp <WhatsAppIcon width="17" height="17" />
        </WhatsAppLink>
        <button
          className="mobile-menu"
          aria-label="Open menu"
          aria-expanded={menu}
          aria-haspopup="dialog"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            setMenu(true);
          }}
        >
          <Menu />
        </button>
      </header>
      {menu && (
        <Modal title="Navigation" className="mobile-nav" onClose={() => setMenu(false)}>
          {nav.map(([n, id], index) => (
            <a
              key={id}
              href={homeHref(id)}
              className={index < 4 ? 'mobile-nav-primary' : undefined}
              onClick={() => setMenu(false)}
            >
              {n}
            </a>
          ))}
        </Modal>
      )}
      <MobileDock
        label="Mobile navigation"
        items={[
          ...nav.slice(0, 4).map(([label, id], index) => ({
            id,
            label,
            icon: [House, BookOpen, Sprout, Flower2][index],
            href: homeHref(id),
            active: activeSection === id,
          })),
          {
            id: 'more',
            label: 'More',
            icon: Menu,
            onClick: () => setMenu(true),
            expanded: menu,
            active: menu || !nav.slice(0, 4).some(([, id]) => id === activeSection),
          },
        ]}
      />
      <main id="main" className={secondaryPage ? 'privacy-notice' : undefined}>
        {children ?? (
          <>
            <section id="home" className="hero">
              <div className="hero-copy">
                <div className="eyebrow reveal">
                  <span /> UMIYA FLORIST · AHMEDABAD
                </div>
                <h1 className="reveal">
                  {hero.headline || (
                    <>
                      Where flowers
                      <br />
                      become <em>memories.</em>
                    </>
                  )}
                </h1>
                <p className="reveal">
                  {hero.description ||
                    'Premium wedding, engagement and event flower decoration, beautifully crafted to make every celebration unforgettable.'}
                </p>
                <div className="hero-actions reveal">
                  <a className="button botanical-button" href="#decorations">
                    Explore Our Occasions <ArrowUpRight size={18} />
                    <Botanical />
                  </a>
                  <WhatsAppLink className="text-link" aria-label="Get a Free Quote on WhatsApp">
                    Get a Free Quote <MoveRight size={18} />
                  </WhatsAppLink>
                </div>
                <div className="hero-caption reveal">
                  <span className="tiny-star">✳</span>
                  <span>
                    FOR LOVE. FOR DEVOTION.
                    <br />
                    FOR EVERY BEAUTIFUL REASON.
                  </span>
                </div>
              </div>
              <div className="hero-image">
                <Image
                  src={hero.image_url || photos.hero}
                  alt="An expressive bouquet of roses and seasonal flowers"
                  fill
                  preload
                  fetchPriority="high"
                  sizes="(max-width:700px) 100vw, 60vw"
                />
                <div className="image-shade" />
                <span className="vertical-caption">THE ART OF GIVING, BEAUTIFULLY REIMAGINED</span>
                <div className="hero-image-label">
                  <span className="hero-feeling">
                    Made with feeling <i>✶</i>
                  </span>
                </div>
              </div>
              <span className="hero-edition">FRESH FLOWERS. TIMELESS FEELINGS.</span>
            </section>
            <ServiceMarquee />
            <section id="about" className="about section-pad">
              <div className="about-image">
                <div className="section-image-viewport">
                  <Image
                    fill
                    src={
                      about.image_url && about.image_url !== photos.wedding
                        ? about.image_url
                        : photos.about
                    }
                    alt="Pink and white floral arrangements decorating an elegant event table"
                    quality={100}
                    sizes="(max-width: 700px) calc(120vw - 38.4px), (max-width: 1050px) 85vw, 1100px"
                  />
                </div>
                <div className="image-stamp">
                  GATHERED<em>with love</em>
                  <Flower2 size={24} />
                </div>
              </div>
              <div className="about-copy">
                <div className="eyebrow">01 — A NOTE FROM OUR STUDIO</div>
                <h2>
                  {about.headline || (
                    <>
                      Some things are
                      <br />
                      better said <em>in flowers.</em>
                    </>
                  )}
                </h2>
                <p>
                  {about.description ||
                    'Flowers are the language of love, devotion, celebration, and remembrance. At Umiya Florist, we bring that language to life — one thoughtful arrangement at a time.'}
                </p>
                <p>
                  From the flowers that begin your morning rituals to the blooms that frame your
                  biggest days, we make room for beauty in every moment.
                </p>
                <a href="#contact" className="text-link">
                  Let’s Create Something Meaningful <ArrowUpRight size={18} />
                </a>
                <div className="signature">With flowers, with feeling.</div>
              </div>
            </section>
            <section id="pooja" className="pooja">
              <div className="pooja-copy">
                <div className="eyebrow">02 — EVERYDAY, SACRED</div>
                <h2>
                  {pooja.headline || (
                    <>
                      A fresh beginning.
                      <br />
                      <em>Every morning.</em>
                    </>
                  )}
                </h2>
                <p>
                  {pooja.description ||
                    'Fresh jasmine, marigolds, rose petals and lovingly strung garlands. Flowers for your daily pooja, your home, and your moments of devotion.'}
                </p>
                <div className="pooja-tags">
                  <span>Loose flowers</span>
                  <span>Fresh garlands</span>
                  <span>Recurring supply</span>
                </div>
                <button className="button" onClick={() => open('Pooja Flower Subscription')}>
                  Enquire About Daily Flowers <ArrowUpRight size={18} />
                </button>
                <small>Tell us your requirements. We’ll help you plan your supply.</small>
              </div>
              <div className="pooja-image">
                <div className="section-image-viewport">
                  <Image
                    fill
                    src={pooja.image_url || photos.petals}
                    alt="Fresh flowers for everyday rituals"
                    sizes="(max-width:700px) 100vw, 50vw"
                  />
                </div>
                <span>BEAUTY IN THE EVERYDAY</span>
              </div>
            </section>
            <section id="decorations" className="decorations decoration-grid-section section-pad">
              <div className="section-top">
                <div>
                  <div className="eyebrow">03 — OCCASIONS, TRANSFORMED</div>
                  <h2>
                    {c.sections.decorations?.headline || (
                      <>
                        Your moments.
                        <br />
                        <em>Our floral imagination.</em>
                      </>
                    )}
                  </h2>
                  <p className="decoration-section-description">
                    {c.sections.decorations?.description ||
                      'From the first idea to the final stem, let’s create a setting that feels entirely yours.'}
                  </p>
                </div>
                <button className="text-link" onClick={() => open('Event Decoration')}>
                  Plan Your Event <ArrowUpRight size={18} />
                </button>
              </div>
              <DecorationGrid
                cards={decorationCards}
                expanded={allDecorations}
                onExpandedChange={setAllDecorations}
              />
            </section>
            <section className="why section-pad">
              <div className="eyebrow">THE FLORIST TOUCH</div>
              <h2>
                {c.sections.why?.headline || (
                  <>
                    It’s all in <em>the details.</em>
                  </>
                )}
              </h2>
              <DetailJourney>
                {[
                  ['01', 'Freshness, first', 'Beautiful stems, chosen with care.'],
                  ['02', 'Made for you', 'Personal arrangements for your occasion.'],
                  [
                    '03',
                    'Everyday & extraordinary',
                    'From morning rituals to milestone celebrations.',
                  ],
                  ['04', 'A personal touch', 'Thoughtful service, from idea to arrangement.'],
                ].map(([n, t, d]) => (
                  <article key={n}>
                    <small>{n}</small>
                    <h3>{t}</h3>
                    <p>{d}</p>
                  </article>
                ))}
              </DetailJourney>
            </section>
            <section
              id="testimonials"
              className="testimonials section-pad"
              aria-labelledby="reviews-heading"
              data-google-place-id="ChIJMa4uAKGDXjkRO22v_3vpe6E"
            >
              <div className="eyebrow">WORDS WE TREASURE</div>
              <h2 id="reviews-heading">
                {testimonials.length > 0
                  ? 'Kind words from our customers.'
                  : 'Discover our Google reviews.'}
              </h2>
              <p className="google-reviews-copy">
                Read customer experiences on Google, or share your experience with Umiya Florist.
              </p>
              <TestimonialCards reviews={testimonials} />
              <div className="google-reviews-actions">
                <a
                  className="button"
                  href="https://www.google.com/maps?cid=11636150781021744443"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Read Reviews on Google (opens in a new tab)"
                >
                  Read Reviews on Google <ArrowUpRight size={18} aria-hidden="true" />
                </a>
                <a
                  className="text-link"
                  href="https://g.page/r/CTttr_976XuhEBM/review"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Write a Review on Google (opens in a new tab)"
                >
                  Write a Review <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              </div>
            </section>
            {c.social.length > 0 && (
              <section className="social section-pad">
                <div className="eyebrow">A LITTLE MORE FROM OUR STUDIO</div>
                <h2>
                  In good <em>company.</em>
                </h2>
                <div className="portfolio-grid">
                  {c.social.map((s) => (
                    <figure key={s.id}>
                      <Image src={s.image_url} width={800} height={800} alt={s.alt_text} />
                      <figcaption>{s.name}</figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            )}
            {c.faqs.length > 0 && (
              <section className="section-pad faq-section">
                <h2>
                  A few <em>thoughtful answers.</em>
                </h2>
                {c.faqs.map((f) => (
                  <details key={f.id}>
                    <summary>{f.name}</summary>
                    <p>{f.answer}</p>
                  </details>
                ))}
              </section>
            )}
            <section id="contact" className="contact section-pad">
              <div>
                <div className="eyebrow">LET SOMETHING BEAUTIFUL BEGIN</div>
                <h2>
                  {contact.headline || (
                    <>
                      Tell us what
                      <br />
                      you’re <em>dreaming of.</em>
                    </>
                  )}
                </h2>
                <p>
                  {contact.description ||
                    'A bouquet, a daily ritual, a once-in-a-lifetime celebration. We’d love to be a part of it.'}
                </p>
                <div className="contact-details">
                  {c.settings.hours && <p>{c.settings.hours}</p>}
                  <WhatsAppLink className="text-link contact-whatsapp-link">
                    <WhatsAppIcon width="18" height="18" /> Chat on WhatsApp{' '}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </WhatsAppLink>
                </div>
              </div>
              <InquiryForm type="General" compact />
            </section>
          </>
        )}
      </main>
      <footer>
        <div className="footer-main">
          <div className="footer-top">
            <Brand
              name={c.settings.name}
              logo={c.settings.logo_url}
              href={homeHref('home')}
              footer
            />
          </div>
          <nav className="footer-nav" aria-label="Footer navigation">
            {[
              { title: 'Explore', ids: ['home', 'about', 'testimonials', 'contact'] },
              { title: 'Flowers & occasions', ids: ['pooja', 'decorations'] },
            ].map((group) => (
              <div className="footer-link-group" key={group.title}>
                <p className="footer-link-title">{group.title}</p>
                {nav
                  .filter(([, id]) => group.ids.includes(id))
                  .map(([name, id]) => (
                    <a key={id} href={homeHref(id)}>
                      {name}
                    </a>
                  ))}
              </div>
            ))}
            <div className="footer-link-group footer-contact">
              <p className="footer-link-title">Contact us</p>
              <span className="footer-detail">
                <MapPin size={16} strokeWidth={1.6} aria-hidden="true" />
                <span>
                  {formattedAddress(c.settings) || c.settings.service_areas || 'AHMEDABAD, GUJARAT'}
                </span>
              </span>
              <a className="footer-detail" href={BUSINESS_PHONE_LINK}>
                <Phone size={16} strokeWidth={1.6} aria-hidden="true" />
                <span>Prem Rami · +91 96241 34939</span>
              </a>
              <a className="footer-email footer-detail" href="mailto:umiyaflorist@gmail.com">
                <Mail size={16} strokeWidth={1.6} aria-hidden="true" />
                <span>Email: umiyaflorist@gmail.com</span>
              </a>
              <a
                className="footer-detail"
                href={contactInstagram}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Instagram size={16} strokeWidth={1.6} aria-hidden="true" />
                <span>@_umiyaflorist</span>
              </a>
            </div>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Umiya Florist</span>
          <CookiePreferencesButton />
          <Link className="footer-privacy-link" href="/privacy">
            Privacy Notice
          </Link>
        </div>
      </footer>
      {occasionAlbum && (
        <Modal
          title={occasionAlbum + ' gallery'}
          className="occasion-gallery-dialog"
          onClose={() => setOccasionAlbum(null)}
        >
          <OccasionGallery
            occasion={occasionAlbum}
            photos={albumEntries.map((photo) => photo.image_url)}
            descriptions={albumEntries.map((photo) => photo.caption)}
            altTexts={albumEntries.map((photo) => photo.alt_text)}
          />
        </Modal>
      )}
      {inquiry && (
        <Modal title="Flower Enquiry" onClose={() => setInquiry('')} dismissOnBackdrop>
          <span className="eyebrow">LET’S MAKE IT MEANINGFUL</span>
          <h2>
            {inquiry === 'Custom Bouquet' ? 'Your bouquet, your way.' : 'A beautiful beginning.'}
          </h2>
          <InquiryForm type={inquiry} />
        </Modal>
      )}
    </div>
  );
}
function validateInquiryEmail(input: HTMLInputElement) {
  const result = optionalInquiryEmailSchema.safeParse(input.value);
  input.setCustomValidity(result.success ? '' : INQUIRY_EMAIL_ERROR);
  return result;
}
function validateInquiryField(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  if (field.name === 'email' && field instanceof HTMLInputElement) {
    validateInquiryEmail(field);
  } else {
    field.setCustomValidity('');
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      const value = field.value.trim();
      if (field.required && !value) field.setCustomValidity('Please complete this field.');
      else if (value && field.minLength > 0 && value.length < field.minLength)
        field.setCustomValidity(`Please enter at least ${field.minLength} characters.`);
      else if (field.name === 'budget' && value && !/^\d+$/.test(value))
        field.setCustomValidity('Enter a budget in whole rupees, without decimals.');
    }
  }
  return field.validity.valid ? '' : field.validationMessage;
}
function InquiryForm({ type, compact = false }: { type: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(''),
    [success, setSuccess] = useState(false),
    [summary, setSummary] = useState<Record<string, string>>({}),
    key = useRef('');
  const submitting = useRef(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const statusId = useId();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  function showFieldError(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
    const message = validateInquiryField(field);
    const label = field.labels?.[0]?.textContent?.trim() || field.name;
    if (message) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', `${statusId}-${field.name}`);
    } else {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
    setFieldErrors((errors) => ({
      ...errors,
      [field.name]: message ? `${label}: ${message}` : '',
    }));
  }
  const custom = type === 'Custom Bouquet',
    pooja = type === 'Pooja Flower Subscription',
    event = !custom && !pooja && type !== 'General' && !type.startsWith('Bouquet:');
  const select = (name: string, label: string, options: string[]) => (
    <label key={name}>
      {label}
      <select
        aria-label={label}
        name={name}
        required
        onChange={(e) => {
          setSummary({ ...summary, [label]: e.target.value });
          if (name === 'frequency' && e.target.value !== 'Custom')
            setFieldErrors((errors) => {
              const next = { ...errors };
              delete next.custom_schedule;
              return next;
            });
        }}
      >
        <option value="">Choose an option</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    for (const field of Array.from(e.currentTarget.elements)) {
      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement ||
        field instanceof HTMLTextAreaElement
      )
        validateInquiryField(field);
    }
    if (!e.currentTarget.reportValidity()) return;
    const email = e.currentTarget.elements.namedItem('email');
    if (email instanceof HTMLInputElement) {
      const result = validateInquiryEmail(email);
      if (!result.success) {
        email.setAttribute('aria-invalid', 'true');
        email.reportValidity();
        email.focus();
        return;
      }
      email.value = result.data ?? '';
    }
    submitting.current = true;
    setBusy(true);
    setStatus('');
    const form = e.currentTarget,
      data = Object.fromEntries(new FormData(form));
    key.current ||= crypto.randomUUID();
    try {
      const r = await fetch('/api/public/inquiries', {
        signal: AbortSignal.timeout(20000),
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          type,
          idempotency_key: key.current,
          marketing_consent: false,
        }),
      });
      const json = await r
        .json()
        .catch(() => ({ error: 'The server could not confirm your enquiry. Please retry.' }));
      if (!r.ok) {
        const field = typeof json.field === 'string' ? form.elements.namedItem(json.field) : null;
        if (field instanceof HTMLElement) {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', statusId);
          field.focus();
        }
        throw new Error(json.error || 'Your enquiry could not be confirmed. Please retry.');
      }
      if (json.received !== true)
        throw new Error('Your enquiry could not be confirmed. Please retry.');
      trackConfirmedEnquiry(key.current, type);
      setSuccess(true);
      form.reset();
      setSummary({});
      setFieldErrors({});
      key.current = '';
    } catch (e) {
      setStatus(
        e instanceof Error && ['TimeoutError', 'AbortError'].includes(e.name)
          ? 'Your enquiry is taking longer than expected. Your details are kept here. Please retry to confirm it without creating a duplicate.'
          : e instanceof TypeError
            ? 'Please check your connection and retry. Your details have been kept.'
            : e instanceof Error
              ? e.message
              : 'Please try again.',
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      aria-busy={busy}
      onBlur={(e) => {
        const field = e.target;
        if (
          field instanceof HTMLInputElement ||
          field instanceof HTMLSelectElement ||
          field instanceof HTMLTextAreaElement
        )
          showFieldError(field);
      }}
      onChange={(e) => {
        const field = e.target;
        if (
          field instanceof HTMLInputElement ||
          field instanceof HTMLSelectElement ||
          field instanceof HTMLTextAreaElement
        ) {
          if (fieldErrors[field.name]) showFieldError(field);
          else {
            field.removeAttribute('aria-invalid');
            field.removeAttribute('aria-describedby');
          }
        }
      }}
      onInvalid={(e) => {
        const field = e.target;
        if (
          field instanceof HTMLInputElement ||
          field instanceof HTMLSelectElement ||
          field instanceof HTMLTextAreaElement
        )
          showFieldError(field);
      }}
      className={`inquiry-form${pooja ? ' inquiry-form-pooja' : ''}`}
      method="post"
      action="/api/public/inquiries"
      onSubmit={submit}
    >
      <noscript>
        <p className="form-status">
          Enable JavaScript to use this online enquiry form. You can still browse the website and
          use the listed contact details.
        </p>
        <style>{'.inquiry-form > .button { display:none !important; }'}</style>
      </noscript>
      <div className="form-grid">
        <label>
          Your name
          <FormInput
            name="name"
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
            placeholder="Full name"
          />
        </label>
        <label>
          Phone number
          <FormInput
            name="phone"
            type="tel"
            required
            pattern={String.raw`\+?[1-9][0-9]{9,14}`}
            maxLength={16}
            title="Use 10–15 digits with an optional +country code"
            autoComplete="tel"
            placeholder="+91"
          />
        </label>
        {!compact && (
          <label>
            Email (optional)
            <FormInput
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              onChange={(event) => validateInquiryEmail(event.currentTarget)}
              onBlur={(event) => {
                event.currentTarget.value = event.currentTarget.value.trim();
                validateInquiryEmail(event.currentTarget);
              }}
              onInvalid={(event) => event.currentTarget.setAttribute('aria-invalid', 'true')}
            />
          </label>
        )}
        {custom && (
          <>
            {select('occasion', 'Occasion', [
              'Birthday',
              'Anniversary',
              'Wedding',
              'Just because',
              'Other',
            ])}
            {select('flowers', 'Flowers', ['Roses', 'Lilies', 'Seasonal mix', 'Florist’s choice'])}
            {select('palette', 'Colour palette', [
              'Burgundy & blush',
              'Ivory & green',
              'Bright & joyful',
              'Soft pastels',
            ])}
            {select('size', 'Bouquet size', ['Petite', 'Classic', 'Grand'])}
            {select('wrapping', 'Wrapping', ['Natural paper', 'Ivory wrap', 'Luxury wrap'])}
            <label>
              Message for the recipient
              <FormInput name="gift_message" maxLength={300} />
            </label>
          </>
        )}
        {pooja &&
          select('frequency', 'Delivery frequency', ['Daily', 'Weekdays', 'Weekly', 'Custom'])}
        {pooja && summary['Delivery frequency'] === 'Custom' && (
          <label className="full">
            Custom delivery dates / schedule
            <textarea
              name="custom_schedule"
              autoComplete="off"
              rows={2}
              required
              maxLength={500}
              placeholder="Enter specific dates, weekdays and preferred delivery time"
            />
          </label>
        )}
        {event && (
          <>
            <label>
              Event type
              <FormInput
                name="event_type"
                required
                defaultValue={type === 'Event Decoration' ? '' : type}
                maxLength={100}
              />
            </label>
            <label>
              Venue / location
              <textarea
                name="venue"
                rows={3}
                required
                maxLength={300}
                autoComplete="off"
                placeholder="Venue name, address and area"
              />
            </label>
            <label>
              Expected guests
              <FormInput name="guests" type="number" min={1} max={100000} step={1} />
            </label>
          </>
        )}
        {!compact && (
          <>
            <label>
              {event ? 'Event date' : 'Preferred date'}
              <FormInput
                name="date"
                type="date"
                required={event}
                min={new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
                  new Date(),
                )}
              />
            </label>
            <label>
              Approximate budget (₹)
              <FormInput
                name="budget"
                type="number"
                min={0}
                max={1000000000000}
                step={1}
                title="Enter a budget in whole rupees, without decimals"
              />
            </label>
          </>
        )}
        {pooja && (
          <>
            <label>
              Delivery address / area
              <textarea
                name="address"
                autoComplete="street-address"
                rows={3}
                required
                maxLength={500}
                placeholder="House / flat, street, area and city"
              />
            </label>
            <label>
              Flower requirements
              <textarea
                name="flowers"
                autoComplete="off"
                rows={3}
                required
                maxLength={500}
                placeholder="Flower types, quantity and preferences"
              />
            </label>
          </>
        )}
        <label className="full">
          {compact ? 'What can we create for you?' : 'Tell us a little more'}
          <textarea
            name="message"
            rows={3}
            required
            minLength={5}
            maxLength={3000}
            placeholder="Your occasion, your ideas, your favourite flowers…"
          />
        </label>
      </div>
      {custom && Object.keys(summary).length > 0 && (
        <div className="selection-summary">
          <span className="eyebrow">YOUR SELECTION</span>
          <p>
            {Object.entries(summary)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' · ')}
          </p>
          <small>A curated enquiry, to be confirmed by our florist.</small>
        </div>
      )}
      <div className="honeypot" aria-hidden="true">
        <label>
          Leave blank
          <FormInput name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <button ref={submitButton} className="button" disabled={busy}>
        {busy ? 'Sending…' : 'Send Your Enquiry'}
        <ArrowUpRight size={18} />
      </button>
      {Object.entries(fieldErrors)
        .filter(([, message]) => message)
        .map(([name, message]) => (
          <p key={name} id={`${statusId}-${name}`} className="form-status" role="alert">
            {message}
          </p>
        ))}
      {status && (
        <p id={statusId} className="form-status" role="status">
          {status}
        </p>
      )}
      {success && <InquirySuccess onDismiss={() => setSuccess(false)} returnFocus={submitButton} />}
    </form>
  );
}
