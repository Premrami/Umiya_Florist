import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
test('public sections, anchor targets and readable server content', async ({ page }) => {
  await page.goto('/?intro=0');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  for (const id of ['home', 'about', 'pooja', 'decorations', 'contact'])
    await expect(page.locator('#' + id)).toHaveCount(1);
  await expect(page.locator('#flowers')).toHaveCount(0);
  await expect(page.locator('#work')).toHaveCount(0);
  const missing = await page
    .locator('a[href^="#"]')
    .evaluateAll((links) =>
      links
        .filter((link) => !document.getElementById((link as HTMLAnchorElement).hash.slice(1)))
        .map((link) => link.getAttribute('href')),
    );
  expect(missing).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('testimonial visibility and icon-labelled contact links use verified business details', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?intro=0');
  const hasTestimonials = await page.locator('#testimonials').count();
  if (!hasTestimonials) await expect(page.locator('a[href="#testimonials"]')).toHaveCount(0);
  else expect(await page.locator('#testimonials blockquote').count()).toBeGreaterThan(0);
  const contact = page.locator('#contact .contact-details');
  await expect(contact.locator('.contact-detail')).toHaveCount(0);
  await expect(
    contact.locator('a[href^="tel:"], a[href^="mailto:"], a[href*="instagram.com"]'),
  ).toHaveCount(0);
  const footer = page.locator('footer');
  await expect(footer.locator('.lucide-map-pin')).toHaveCount(1);
  await expect(footer.locator('a[href="tel:+919624134939"] .lucide-phone')).toBeVisible();
  await expect(
    footer.locator('a[href="mailto:umiyaflorist@gmail.com"] .lucide-mail'),
  ).toBeVisible();
  const instagram = footer.getByRole('link', { name: '@_umiyaflorist', exact: true });
  await expect(instagram.locator('.lucide-instagram')).toBeVisible();
  await expect(instagram).toHaveAttribute('href', 'https://www.instagram.com/_umiyaflorist/');
  await expect(contact.locator('.contact-whatsapp-link')).toHaveCount(1);
  expect(await contact.locator('.contact-whatsapp-link').getAttribute('href')).toMatch(
    /^https:\/\/wa.me\/919624134939\?text=/,
  );
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await contact.evaluate((el) =>
        [...el.querySelectorAll('.contact-whatsapp-link')].every((row) => {
          const r = row.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        }),
      ),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page
    .context()
    .route('https://www.instagram.com/_umiyaflorist/', (route) =>
      route.fulfill({ contentType: 'text/html', body: 'Instagram destination check' }),
    );
  const popupReady = page.waitForEvent('popup');
  await instagram.click();
  const popup = await popupReady;
  await popup.waitForLoadState('domcontentloaded');
  expect(popup.url()).toBe('https://www.instagram.com/_umiyaflorist/');
  await popup.close();
  expect(errors).toEqual([]);
});

test('inquiry errors, retry, duplicate prevention and success without live submissions', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/public/inquiries', async (route) => {
    requests++;
    await new Promise((resolve) => setTimeout(resolve, 180));
    await route.fulfill({
      status: requests === 1 ? 400 : 201,
      json:
        requests === 1
          ? { error: 'Please check your phone number.', field: 'phone' }
          : { received: true },
    });
  });
  await page.goto('/?intro=0');
  await page.getByRole('button', { name: 'Plan Your Event', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Flower Enquiry', exact: true });
  await dialog.getByLabel('Your name').fill('Audit test');
  await dialog.getByLabel('Phone number').fill('+91abc9876543210');
  await expect(dialog.getByLabel('Phone number')).toHaveValue('+919876543210');
  await dialog.getByLabel('Event type', { exact: true }).fill('Wedding');
  await dialog.getByLabel('Venue / location').fill('Audit venue');
  await dialog.getByLabel('Event date').fill('2099-12-31');
  await expect(dialog.getByLabel('Preferred contact', { exact: true })).toHaveCount(0);
  await dialog
    .getByLabel('Tell us a little more')
    .fill('Test data only — do not send to a provider.');
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Send Your Enquiry' }).click();
  await expect(dialog.getByRole('status')).toContainText('Please check your phone number.');
  await expect(page.getByRole('dialog', { name: 'Enquiry Sent', exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel('Phone number').fill('+919876543211');
  await expect(dialog.getByLabel('Phone number')).not.toHaveAttribute('aria-invalid', 'true');
  await dialog.locator('form').evaluate((form) => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  const confirmation = page.getByRole('dialog', { name: 'Enquiry Sent', exact: true });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.getByRole('status')).toContainText('received');
  await expect(confirmation.getByRole('button', { name: 'Done', exact: true })).toBeFocused();
  await confirmation.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(dialog).toBeVisible();
  expect(requests).toBe(2);
  await expect(dialog.getByLabel('Your name')).toHaveValue('');
});
test('private access stays protected', async ({ page, request }) => {
  await page.goto('/admin/clients');
  await expect(page).toHaveURL(/\/login/);
  const response = await request.get('/api/admin/clients');
  expect([401, 503]).toContain(response.status());
  expect(response.headers()['x-robots-tag']).toContain('noindex');
});
test('mobile More and desktop menu retain keyboard close and focus return', async ({
  page,
}, info) => {
  await page.goto('/?intro=0');
  if (info.project.name.endsWith('mobile')) {
    const dock = page.getByRole('navigation', { name: 'Mobile navigation', exact: true });
    expect(await dock.locator('.dock-item').allTextContents()).toEqual([
      'Home',
      'About',
      'Pooja Flowers',
      'Decorations',
      'More',
    ]);
    const more = dock.getByRole('button', { name: 'More' });
    await more.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
    await more.click();
    await page.getByRole('dialog').getByRole('link', { name: 'Contact', exact: true }).click();
    await expect(page).toHaveURL(/#contact$/);
  } else {
    const link = page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'About', exact: true });
    await link.click();
    await expect(page).toHaveURL(/#about$/);
  }
});
test('normal animated introduction remains skippable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?intro=1');
  await expect(page.locator('.home-entrance-content')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.home-entrance-content')).not.toHaveAttribute('inert', '');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
test('server-rendered content is readable without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#contact .inquiry-form')).toHaveAttribute('method', 'post');
  await context.close();
});
test('branded 404 and restored privacy notice', async ({ page }) => {
  const r = await page.goto('/this-page-does-not-exist');
  expect(r?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('out of place');
  const notice = await page.goto('/privacy');
  expect(notice?.status()).toBe(200);
  await expect(page).toHaveTitle('Privacy Notice | Umiya Florist');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy Notice');
});

test('full flower-to-logo sequence survives lazy loading', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const state = { seed: false, flower: false, bud: false, opened: false };
    (window as any).__introChecks = state;
    let started = false;
    const timer = setInterval(() => {
      const intro = document.querySelector('.brand-intro');
      if (intro) started = true;
      const seed = document.querySelector<SVGElement>('.intro-seed');
      const flower = document.querySelector('.intro-flower-heart');
      const bud = document.querySelector('.intro-y-bud');
      if (seed?.style.transform) state.seed = true;
      if (flower && Number(getComputedStyle(flower).opacity) > 0.9) state.flower = true;
      if (bud?.getAttribute('transform') === 'scale(1)') state.bud = true;
      if (started && !intro) {
        state.opened = true;
        clearInterval(timer);
      }
    }, 40);
  });
  await page.goto('/?intro=1');
  await page.waitForFunction(() => (window as any).__introChecks.opened, { timeout: 20000 });
  expect(await page.evaluate(() => (window as any).__introChecks)).toEqual({
    seed: true,
    flower: true,
    bud: true,
    opened: true,
  });
});

test('contact inquiry shows a responsive confirmation and Escape returns focus', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/public/inquiries', async (route) => {
    requests++;
    await route.fulfill({ status: 201, json: { received: true } });
  });
  await page.goto('/?intro=0');
  const form = page.locator('#contact .inquiry-form');
  await form.getByLabel('Your name', { exact: true }).fill('Confirmation test');
  await form.getByLabel('Phone number', { exact: true }).fill('+919876543210');
  await form
    .getByLabel('What can we create for you?', { exact: true })
    .fill('Test only; do not send a real message.');
  const submit = form.getByRole('button', { name: 'Send Your Enquiry', exact: true });
  await submit.click();
  const confirmation = page.getByRole('dialog', { name: 'Enquiry Sent', exact: true });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.getByRole('status')).toContainText('received');
  expect(
    await confirmation.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      return (
        bounds.left >= 0 &&
        bounds.right <= innerWidth &&
        bounds.top >= 0 &&
        bounds.bottom <= innerHeight &&
        el.scrollWidth <= el.clientWidth
      );
    }),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(confirmation).toHaveCount(0);
  await expect(submit).toBeFocused();
  await expect(form.getByLabel('Your name', { exact: true })).toHaveValue('');
  expect(requests).toBe(1);
});

test('occasion gallery opens beside inquiry action, browses its photos and restores focus', async ({
  page,
}) => {
  await page.goto('/?intro=0');
  const opener = page.getByRole('link', { name: 'View Wedding Gallery', exact: true });
  await page.getByRole('article', { name: 'Weddings', exact: true }).focus();
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Weddings gallery', exact: true });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const first = dialog.getByRole('button', { name: 'Open weddings photo 1', exact: true });
  if (await first.count()) {
    await first.click();
    await expect(dialog.getByRole('status')).toContainText('Photo 1 of');
    await dialog.getByRole('button', { name: 'Back to Gallery', exact: true }).click();
    await expect(first).toBeFocused();
  } else await expect(dialog).toContainText('updating our portfolio for this occasion');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await page.getByRole('button', { name: 'View All Decorations', exact: true }).click();
  await page.getByRole('article', { name: 'Balloon Decorations', exact: true }).focus();
  await page.getByRole('link', { name: 'View Balloon Decoration Gallery', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Balloon Decorations gallery', exact: true }),
  ).toBeVisible();
});

for (const kind of ['daily', 'event'] as const) {
  test(`${kind} inquiry preserves required details, validation and confirmation`, async ({
    page,
  }) => {
    const submissions: Record<string, unknown>[] = [];
    await page.route('**/api/public/inquiries', async (route) => {
      submissions.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, json: { received: true } });
    });
    await page.goto('/?intro=0');
    await page
      .getByRole('button', {
        name: kind === 'daily' ? 'Enquire About Daily Flowers' : 'Plan Your Event',
        exact: true,
      })
      .click();
    const dialog = page.locator('.inquiry-dialog[open]');
    const send = dialog.getByRole('button', { name: 'Send Your Enquiry', exact: true });
    await send.click();
    expect(submissions).toHaveLength(0);
    await dialog.getByLabel('Your name', { exact: true }).fill('Audit fixture');
    await dialog.getByLabel('Phone number', { exact: true }).fill('+91abc9876543210');
    await expect(dialog.getByLabel('Phone number', { exact: true })).toHaveValue('+919876543210');
    await dialog.getByLabel('Tell us a little more').fill('Simulated audit inquiry only.');
    if (kind === 'daily') {
      await dialog.getByLabel('Delivery address / area').fill('Audit test area');
      await dialog.getByLabel('Flower requirements').fill('Seasonal flowers');
      await dialog.getByLabel('Delivery frequency', { exact: true }).selectOption('Daily');
    } else {
      await dialog.getByLabel('Event type').fill('Wedding');
      await dialog.getByLabel('Venue / location').fill('Audit venue');
      await dialog.getByLabel('Event date').fill('2099-12-31');
      await expect(dialog.getByLabel('Preferred contact', { exact: true })).toHaveCount(0);
      await expect(dialog.locator('textarea[name="venue"]')).toHaveCount(1);
      const guests = dialog.getByLabel('Expected guests');
      await guests.fill('25');
      await guests.pressSequentially('eabc');
      await expect(guests).toHaveValue('25');
      await dialog.getByLabel('Approximate budget (₹)').fill('2500');
    }
    const budget = dialog.getByLabel('Approximate budget (₹)');
    await expect(budget).toHaveAttribute('step', '1');
    await expect(budget).toHaveAttribute('inputmode', 'numeric');
    await budget.fill('2500');
    await budget.press('.');
    await expect(budget).toHaveValue('2500');
    expect(
      await budget.evaluate((field) => {
        const clipboard = new DataTransfer();
        clipboard.setData('text/plain', '2500.50');
        return field.dispatchEvent(
          new ClipboardEvent('paste', {
            bubbles: true,
            cancelable: true,
            clipboardData: clipboard,
          }),
        );
      }),
    ).toBe(false);
    const email = dialog.getByLabel('Email (optional)', { exact: true });
    for (const invalidEmail of [
      'name@gmail',
      'name@@example.com',
      'name..test@example.com',
      'name@example..com',
    ]) {
      await email.fill(invalidEmail);
      await email.blur();
      await expect(
        dialog.getByRole('alert').filter({ hasText: 'Email (optional):' }),
      ).toContainText('name@example.com');
      await send.click();
      expect(submissions).toHaveLength(0);
      await expect(email).toBeFocused();
      expect(await email.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(false);
      expect(await email.evaluate((input: HTMLInputElement) => input.validationMessage)).toContain(
        'name@example.com',
      );
    }
    await email.fill('');
    expect(await email.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(true);
    await email.fill('  first.last+event@example.co.in  ');
    await email.blur();
    await expect(email).toHaveValue('first.last+event@example.co.in');
    expect(await email.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(true);
    await send.click();
    await expect(page.getByRole('dialog', { name: 'Enquiry Sent', exact: true })).toBeVisible();
    expect(submissions).toHaveLength(1);
    expect(submissions[0]).toMatchObject({
      name: 'Audit fixture',
      email: 'first.last+event@example.co.in',
      phone: '+919876543210',
      marketing_consent: false,
      ...(kind === 'daily'
        ? {
            type: 'Pooja Flower Subscription',
            address: 'Audit test area',
            flowers: 'Seasonal flowers',
            frequency: 'Daily',
          }
        : {
            type: 'Event Decoration',
            event_type: 'Wedding',
            venue: 'Audit venue',
            date: '2099-12-31',
            guests: '25',
            budget: '2500',
          }),
    });
  });
}

test('decoration cards retain nine categories in a responsive grid with readable actions', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'Responsive grid viewport regression');
  const names = [
    'Weddings',
    'Engagements',
    'Birthdays',
    'Anniversaries',
    'Corporate Events',
    'Home Decorations',
    'Artificial Flowers',
    'Balloon Decorations',
    'Custom Events',
  ];
  await page.goto('/?intro=0');
  const section = page.locator('#decorations');
  await expect(section.getByRole('heading', { level: 2 })).toContainText('Your moments.');
  await expect(section.locator('.event-tabs, .event-feature')).toHaveCount(0);
  expect(
    await section
      .locator('.decoration-section-description')
      .evaluate((el) => el.previousElementSibling?.tagName),
  ).toBe('H2');
  await expect(section.locator('.decoration-card h3')).toHaveText(names);
  await section.getByRole('button', { name: 'View All Decorations', exact: true }).click();
  for (const width of [320, 431, 700, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const grid = section.locator('.decoration-card-grid').first();
    expect(
      await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
    ).toBe(width > 1050 ? 3 : width > 700 ? 2 : 1);
    const cards = section.locator('.decoration-card');
    for (let index = 0; index < names.length; index++) {
      const card = cards.nth(index);
      await card.focus();
      await expect(card.locator('.occasion-inquiry-button')).toBeVisible();
      await expect(card.locator('.occasion-gallery-button')).toBeVisible();
      expect(
        await card.evaluate((el) => {
          const card = el.getBoundingClientRect();
          return [...el.querySelectorAll('.occasion-actions > *')].every((action) => {
            const r = action.getBoundingClientRect();
            return (
              r.left >= card.left &&
              r.right <= card.right &&
              r.bottom <= card.bottom &&
              r.height >= 44
            );
          });
        }),
      ).toBe(true);
      await expect(card.locator('img')).toHaveAttribute('alt', names[index] + ' floral decoration');
      expect(await card.locator('img').evaluate((el) => getComputedStyle(el).objectFit)).toBe(
        'cover',
      );
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const sizes = await cards.evaluateAll((elements) =>
      elements.map((el) => [el.clientWidth, el.clientHeight]),
    );
    expect(new Set(sizes.map((size) => size.join(':'))).size).toBeLessThanOrEqual(2);
  }
});

test('desktop cards slide bottom-aligned copy upward and reveal actions with gallery focus return', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'Desktop hover and keyboard regression');
  await page.goto('/?intro=0');
  await expect(page.locator('.brand-intro')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const card = page.getByRole('article', { name: 'Weddings', exact: true });
  await card.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await expect(card.locator('.decoration-card-details')).toBeHidden();
  await expect(card.locator('.decoration-card-description')).toBeVisible();
  const titleBefore = await card.locator('h3').boundingBox();
  const descriptionBefore = await card.locator('.decoration-card-description').boundingBox();
  await card.hover();
  await expect(card.locator('.occasion-inquiry-button')).toBeVisible();
  const titleAfter = (await card.locator('h3').boundingBox())!;
  const descriptionAfter = (await card.locator('.decoration-card-description').boundingBox())!;
  const revealedHeight = (await card.locator('.decoration-card-details').boundingBox())!.height;
  expect(titleBefore!.y - titleAfter.y).toBeCloseTo(revealedHeight, 0);
  expect(descriptionBefore!.y - descriptionAfter.y).toBeCloseTo(revealedHeight, 0);
  expect(await card.locator('img').evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  await page.mouse.move(0, 0);
  await expect(card.locator('.decoration-card-details')).toBeHidden();
  expect(await card.locator('h3').boundingBox()).toEqual(titleBefore);
  expect(await card.locator('.decoration-card-description').boundingBox()).toEqual(
    descriptionBefore,
  );
  await card.focus();
  await expect(card.locator('.occasion-inquiry-button')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(card.locator('.occasion-inquiry-button')).toBeFocused();
  await page.keyboard.press('Tab');
  const gallery = card.getByRole('link', { name: 'View Wedding Gallery', exact: true });
  await expect(gallery).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Weddings gallery', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(gallery).toBeFocused();
});

test('a missing decoration image is reported without replacing it or hiding other categories', async ({
  page,
}) => {
  await page.route('**/_next/image?*', (route) => {
    const source = new URL(route.request().url()).searchParams.get('url') || '';
    return source.includes('birthday-card-portrait') ? route.abort() : route.continue();
  });
  await page.goto('/?intro=0');
  const birthday = page.getByRole('article', { name: 'Birthdays', exact: true });
  await birthday.scrollIntoViewIfNeeded();
  await expect(birthday.getByRole('status')).toHaveText('Photo currently unavailable.');
  await birthday.focus();
  await expect(birthday.locator('.occasion-inquiry-button')).toBeVisible();
  await expect(birthday.locator('img')).toHaveCount(0);
  await expect(page.locator('.decoration-card')).toHaveCount(9);
  await expect(
    page.getByRole('article', { name: 'Weddings', exact: true }).locator('img'),
  ).toHaveCount(1);
});

test('one trailing decoration toggle follows a continuous grid and returns access after collapse', async ({
  page,
}) => {
  await page.goto('/?intro=0');
  const grid = page.locator('#decoration-more-cards');
  const cards = grid.locator('.decoration-card');
  const extra = cards.nth(3);
  const toggle = page.locator('.decoration-toggle button');
  await expect(page.locator('#decorations .decoration-card-grid')).toHaveCount(1);
  await expect(cards).toHaveCount(9);
  await expect(page.locator('.decoration-card:visible')).toHaveCount(3);
  await expect(extra).toHaveAttribute('hidden', '');
  await expect(extra).toHaveAttribute('inert', '');
  await extra.focus();
  await expect(extra).not.toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveAttribute('aria-controls', 'decoration-more-cards');
  expect(await toggle.evaluate((el) => el.parentElement?.previousElementSibling?.id)).toBe(
    'decoration-more-cards',
  );
  await toggle.click();
  await expect(toggle).toHaveText('View Less');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.decoration-card:visible')).toHaveCount(9);
  await expect(extra).not.toHaveAttribute('inert');
  expect(
    await toggle.evaluate((el) => {
      const cards = [...document.querySelectorAll('.decoration-card')].map((card) =>
        card.getBoundingClientRect(),
      );
      return el.getBoundingClientRect().top > Math.max(...cards.map((card) => card.bottom));
    }),
  ).toBe(true);
  const layout = await grid.evaluate((el) => {
    const cards = [...el.children].map((card) => card.getBoundingClientRect());
    const rows = [...new Set(cards.map((card) => Math.round(card.top)))];
    const gap = parseFloat(getComputedStyle(el).rowGap);
    return rows.slice(1).every((top, index) => {
      const bottom = Math.max(
        ...cards.filter((card) => Math.round(card.top) === rows[index]).map((card) => card.bottom),
      );
      return Math.abs(top - bottom - gap) < 1;
    });
  });
  expect(layout).toBe(true);
  await toggle.click();
  await expect(toggle).toHaveText('View All Decorations');
  await expect(page.locator('.decoration-card:visible')).toHaveCount(3);
  await expect(extra).toHaveAttribute('inert', '');
  await expect(toggle).toBeFocused();
  await expect(toggle).toBeInViewport();
  expect(
    await toggle.evaluate((el) => {
      const cards = [...document.querySelectorAll('.decoration-card:not([hidden])')];
      return (
        el.getBoundingClientRect().top >
        Math.max(...cards.map((card) => card.getBoundingClientRect().bottom))
      );
    }),
  ).toBe(true);
});

test('animated decoration collapse preserves card sizes and brings the trailing toggle back into view', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'Normal-motion responsive collapse regression');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/?intro=0');
    const card = page.locator('.decoration-card').first();
    const size = await card.evaluate((el) => [el.clientWidth, el.clientHeight]);
    const toggle = page.locator('.decoration-toggle button');
    await toggle.click();
    await page.locator('#decoration-more-cards').evaluate(async (el) => {
      await Promise.all(el.getAnimations().map((animation) => animation.finished));
    });
    expect(await card.evaluate((el) => [el.clientWidth, el.clientHeight])).toEqual(size);
    await expect(page.locator('.decoration-card:visible')).toHaveCount(9);
    await toggle.click();
    await expect(page.locator('.decoration-card:visible')).toHaveCount(3);
    await expect
      .poll(() =>
        toggle.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const dock = document.querySelector('.mobile-dock');
          const bottom =
            dock && getComputedStyle(dock).display !== 'none'
              ? dock.getBoundingClientRect().top
              : innerHeight;
          return rect.top >= 0 && rect.bottom <= bottom;
        }),
      )
      .toBe(true);
    await expect(toggle).toBeFocused();
    expect(await card.evaluate((el) => [el.clientWidth, el.clientHeight])).toEqual(size);
  }
});

test('gallery anchors have working direct links without replacing existing modal actions', async ({
  page,
}) => {
  await page.goto('/?intro=0');
  const href = await page
    .locator('.decoration-card')
    .filter({ has: page.locator('h3', { hasText: 'Corporate Events' }) })
    .locator('.occasion-gallery-button')
    .getAttribute('href');
  expect(href).toBe('/?decoration-gallery=Corporate%20Events#decorations');
  await page.goto(href!.replace('/?', '/?intro=0&'));
  await expect(
    page.getByRole('dialog', { name: 'Corporate Events gallery', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'View Less', exact: true })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
});

test('tablet header centres its logo and navigation links are readable and usable', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Tablet viewport regression');
  for (const width of [600, 701, 768, 820, 1024, 1050]) {
    await page.setViewportSize({ width, height: 840 });
    await page.goto('/?intro=0');
    const header = page.locator('.site-header');
    const menu = header.getByRole('button', { name: 'Open menu' });
    await expect(menu).toBeVisible();
    await expect(header.locator('.brand-logo')).toBeVisible();
    await expect(header.locator('.header-contact:visible')).toBeVisible();
    expect(
      await header.evaluate((el) => {
        const contact = [...el.querySelectorAll('.header-contact')]
          .find((link) => link.getClientRects().length > 0)!
          .getBoundingClientRect();
        const menu = el.querySelector('.mobile-menu')!.getBoundingClientRect();
        const logo = el.querySelector('.wordmark')!.getBoundingClientRect();
        if (innerWidth >= 701)
          return (
            Math.abs((logo.left + logo.right) / 2 - innerWidth / 2) < 1 &&
            menu.right < logo.left &&
            contact.left > logo.right &&
            contact.right <= innerWidth
          );
        return menu.left - contact.right <= 20 && menu.right <= innerWidth;
      }),
    ).toBe(true);
    if (width >= 701)
      await expect(header.getByRole('link', { name: 'Let’s Talk Flowers' })).toBeVisible();
    await menu.click();
    const dialog = page.getByRole('dialog', { name: 'Navigation', exact: true });
    await expect(dialog).toBeVisible();
    for (const name of [
      'Home',
      'About',
      'Pooja Flowers',
      'Decorations',
      ...((await page.locator('#testimonials').count()) ? ['Testimonials'] : []),
      'Contact',
    ]) {
      const link = dialog.getByRole('link', { name, exact: true });
      await expect(link).toBeVisible();
      expect(await link.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(17, 17, 17)');
    }
    expect(await dialog.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      'rgb(247, 241, 236)',
    );
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(menu).toBeFocused();
    await menu.click();
    await page
      .getByRole('dialog', { name: 'Navigation', exact: true })
      .getByRole('link', { name: 'Decorations', exact: true })
      .click();
    await expect(page.getByRole('dialog', { name: 'Navigation', exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/#decorations$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

test('enquiry fields show persistent errors on blur and clear them after correction', async ({
  page,
}) => {
  let submissions = 0;
  await page.route('**/api/public/inquiries', (route) => {
    submissions++;
    return route.fulfill({ status: 201, json: { received: true } });
  });
  await page.goto('/?intro=0');
  const contact = page.locator('#contact .inquiry-form');
  for (const [name, invalid, valid] of [
    ['name', '   ', 'Test customer'],
    ['phone', '123', '+919876543210'],
    ['message', '   ', 'Wedding decoration enquiry'],
  ]) {
    const field = contact.locator(`[name="${name}"]`);
    await field.fill(invalid);
    await field.blur();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(contact.locator('[role="alert"]')).toHaveCount(1);
    await field.fill(valid);
    await expect(field).not.toHaveAttribute('aria-invalid', 'true');
    await expect(contact.locator('[role="alert"]')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Plan Your Event', exact: true }).click();
  const form = page.locator('.inquiry-dialog[open] form');
  for (const [name, invalid, valid] of [
    ['email', 'name@gmail', 'effsf@mail.com'],
    ['event_type', '   ', 'Wedding'],
    ['venue', '   ', 'Event venue'],
    ['guests', '0', '25'],
    ['guests', '1.5', '25'],
    ['guests', '100001', '25'],
    ['date', '2000-01-01', '2099-12-31'],
    ['budget', '-1', '2500'],
    ['budget', '1.001', '2500'],
  ]) {
    const field = form.locator(`[name="${name}"]`);
    await field.fill(invalid);
    await field.blur();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    const errorId = await field.getAttribute('aria-describedby');
    await expect(page.locator(`[id="${errorId}"]`)).toBeVisible();
    await field.fill(valid);
    await expect(field).not.toHaveAttribute('aria-invalid', 'true');
  }
  await expect(form.locator('[role="alert"]')).toHaveCount(0);
  expect(submissions).toBe(0);
});

test('custom daily delivery asks for a schedule and includes it in the enquiry', async ({
  page,
}) => {
  const submissions: Record<string, unknown>[] = [];
  await page.route('**/api/public/inquiries', (route) => {
    submissions.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { received: true } });
  });
  await page.goto('/?intro=0');
  await page.getByRole('button', { name: 'Enquire About Daily Flowers', exact: true }).click();
  const form = page.locator('.inquiry-form-pooja');
  const schedule = form.getByLabel('Custom delivery dates / schedule', { exact: true });
  const frequency = form.getByLabel('Delivery frequency', { exact: true });
  await expect(schedule).toHaveCount(0);
  await form.getByLabel('Your name', { exact: true }).fill('Schedule test customer');
  await form.getByLabel('Phone number', { exact: true }).fill('+12025550128');
  await form.getByLabel('Delivery address / area').fill('Test address');
  await form.getByLabel('Flower requirements').fill('Jasmine and roses');
  await form.getByLabel('Tell us a little more').fill('Browser test only; do not contact.');
  await frequency.selectOption('Custom');
  await expect(schedule).toBeVisible();
  await form.getByRole('button', { name: 'Send Your Enquiry', exact: true }).click();
  expect(submissions).toHaveLength(0);
  await expect(schedule).toBeFocused();
  await expect(schedule).toHaveAttribute('aria-invalid', 'true');
  await frequency.selectOption('Daily');
  await expect(schedule).toHaveCount(0);
  await expect(form.getByRole('alert')).toHaveCount(0);
  await frequency.selectOption('Custom');
  await schedule.fill('12 and 19 December, then every Monday at 8 am');
  await form.getByRole('button', { name: 'Send Your Enquiry', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Enquiry Sent', exact: true })).toBeVisible();
  expect(submissions).toHaveLength(1);
  expect(submissions[0]).toMatchObject({
    frequency: 'Custom',
    custom_schedule: '12 and 19 December, then every Monday at 8 am',
  });
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(schedule).toHaveCount(0);
  await expect(frequency).toHaveValue('');
});

test('real browser autofill preserves enquiry styling, values and submission', async ({ page }) => {
  const submissions: Record<string, unknown>[] = [];
  await page.route('**/api/public/inquiries', (route) => {
    submissions.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { received: true } });
  });
  await page.goto('/?intro=0');
  await page.getByRole('button', { name: 'Enquire About Daily Flowers', exact: true }).click();
  const form = page.locator('.inquiry-form-pooja');
  const name = form.getByLabel('Your name', { exact: true });
  const font = await name.evaluate((field) => ({
    family: getComputedStyle(field).fontFamily,
    size: getComputedStyle(field).fontSize,
  }));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('Autofill.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: '.inquiry-form-pooja input[name="name"]',
  });
  const { node } = await cdp.send('DOM.describeNode', { nodeId });
  await cdp.send('Autofill.trigger', {
    fieldId: node.backendNodeId,
    address: {
      fields: [
        { name: 'NAME_FULL', value: 'Autofill Test Customer' },
        { name: 'EMAIL_ADDRESS', value: 'fixture@example.com' },
        { name: 'PHONE_HOME_WHOLE_NUMBER', value: '+919876543210' },
        { name: 'ADDRESS_HOME_STREET_ADDRESS', value: 'Test house\nTest street' },
        { name: 'ADDRESS_HOME_COUNTRY', value: 'IN' },
      ],
    },
  });
  await expect(name).toHaveValue('Autofill Test Customer');
  await expect(form.getByLabel('Email (optional)', { exact: true })).toHaveValue(
    'fixture@example.com',
  );
  await expect(form.getByLabel('Delivery address / area')).toHaveValue('Test house\nTest street');
  for (const fieldName of ['name', 'phone', 'email', 'address']) {
    const field = form.locator(`[name="${fieldName}"]`);
    expect(await field.evaluate((el) => el.matches(':autofill'))).toBe(true);
    await field.blur();
    await expect(field).toHaveCSS('font-family', font.family);
    await expect(field).toHaveCSS('font-size', font.size);
    await expect(field).toHaveCSS('-webkit-text-fill-color', 'rgb(46, 42, 43)');
    await expect(field).toHaveCSS('box-shadow', 'rgb(247, 241, 236) 0px 0px 0px 1000px inset');
  }
  await form.getByLabel('Delivery frequency', { exact: true }).selectOption('Daily');
  await form.getByLabel('Flower requirements').fill('Jasmine for daily delivery');
  await form.getByLabel('Tell us a little more').fill('Autofill test only; do not contact.');
  await form.getByRole('button', { name: 'Send Your Enquiry', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Enquiry Sent', exact: true })).toBeVisible();
  expect(submissions).toHaveLength(1);
  expect(submissions[0]).toMatchObject({
    name: 'Autofill Test Customer',
    email: 'fixture@example.com',
    address: 'Test house\nTest street',
  });
  await cdp.detach();
});

for (const openerLabel of ['Plan Your Event', 'Enquire About Daily Flowers']) {
  test(`${openerLabel} popup closes only when clicking its outside backdrop`, async ({
    page,
  }, testInfo) => {
    await page.goto('/?intro=0');
    const opener = page.getByRole('button', { name: openerLabel, exact: true });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Flower Enquiry', exact: true });
    const name = dialog.getByLabel('Your name', { exact: true });
    await name.fill('Backdrop test customer');
    const rect = await dialog.boundingBox();
    if (!rect) throw new Error('Missing enquiry popup');
    await page.mouse.click(rect.x + 5, rect.y + 65);
    await expect(dialog).toBeVisible();
    await expect(name).toHaveValue('Backdrop test customer');
    const field = await name.boundingBox();
    if (!field) throw new Error('Missing form field');
    await page.mouse.move(field.x + 20, field.y + 20);
    await page.mouse.down();
    await page.mouse.move(4, 4);
    await page.mouse.up();
    await expect(dialog).toBeVisible();
    if (testInfo.project.name === 'mobile') await page.touchscreen.tap(4, 4);
    else await page.mouse.click(4, 4);
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    await opener.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}

test('enquiry timeout and malformed acknowledgements preserve data and the retry key', async ({
  page,
}) => {
  const attempts: Record<string, unknown>[] = [];
  await page.route('**/api/public/inquiries', async (route) => {
    attempts.push(route.request().postDataJSON());
    if (attempts.length === 1) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({ status: 201, json: { received: true } }).catch(() => {});
    } else if (attempts.length === 2) {
      await route.fulfill({
        status: 502,
        contentType: 'text/html',
        body: '<html>Gateway unavailable</html>',
      });
    } else if (attempts.length === 3) {
      await route.fulfill({ status: 200, json: {} });
    } else await route.fulfill({ status: 201, json: { received: true } });
  });
  await page.goto('/?intro=0#contact');
  const form = page.locator('#contact form');
  await form.getByLabel('Your name').fill('Local timeout fixture');
  await form.getByLabel('Phone number').fill('+12025550123');
  await form
    .getByLabel('What can we create for you?')
    .fill('Preserve this enquiry after a network timeout.');
  // Shorten only the browser test deadline; production keeps the 20-second limit.
  await page.evaluate(() => {
    const native = AbortSignal.timeout.bind(AbortSignal);
    let first = true;
    AbortSignal.timeout = (ms) => native(first ? ((first = false), 100) : ms);
  });
  await form.getByRole('button', { name: 'Send Your Enquiry' }).click();
  await expect(form.getByRole('status')).toContainText('taking longer than expected');
  for (const expected of ['could not confirm', 'could not be confirmed']) {
    await expect(form.getByLabel('Your name')).toHaveValue('Local timeout fixture');
    await form.getByRole('button', { name: 'Send Your Enquiry' }).click();
    await expect(form.getByRole('status')).toContainText(expected);
    await expect(page.getByRole('dialog', { name: 'Enquiry Sent', exact: true })).toHaveCount(0);
  }
  await form.getByRole('button', { name: 'Send Your Enquiry' }).click();
  await expect(page.getByRole('dialog', { name: 'Enquiry Sent', exact: true })).toBeVisible();
  expect(attempts).toHaveLength(4);
  expect(new Set(attempts.map((a) => a.idempotency_key)).size).toBe(1);
  expect(
    attempts.every((a) => a.message === 'Preserve this enquiry after a network timeout.'),
  ).toBe(true);
});
