import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
test('public sections, anchor targets and readable server content', async ({ page }) => {
  await page.goto('/?intro=0');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  for (const id of ['home', 'about', 'pooja', 'decorations', 'testimonials', 'contact'])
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
  await page.getByRole('button', { name: 'Plan your event', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Flower inquiry', exact: true });
  await dialog.getByLabel('Your name').fill('Audit test');
  await dialog.getByLabel('Phone number').fill('+91abc9876543210');
  await expect(dialog.getByLabel('Phone number')).toHaveValue('+919876543210');
  await dialog.getByLabel('Event type', { exact: true }).fill('Wedding');
  await dialog.getByLabel('Venue / location').fill('Audit venue');
  await dialog.getByLabel('Event date').fill('2099-12-31');
  await dialog.getByLabel('Preferred contact', { exact: true }).selectOption('WhatsApp');
  await dialog
    .getByLabel('Tell us a little more')
    .fill('Test data only — do not send to a provider.');
  await expect(dialog.getByRole('checkbox')).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Send your inquiry' }).click();
  await expect(dialog.getByRole('status')).toContainText('Please check your phone number.');
  await expect(page.getByRole('dialog', { name: 'Inquiry sent', exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel('Phone number').fill('+919876543211');
  await expect(dialog.getByLabel('Phone number')).not.toHaveAttribute('aria-invalid', 'true');
  await dialog.locator('form').evaluate((form) => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  const confirmation = page.getByRole('dialog', { name: 'Inquiry sent', exact: true });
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
test('branded 404 and privacy metadata', async ({ page }) => {
  const r = await page.goto('/this-page-does-not-exist');
  expect(r?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('out of place');
  await page.goto('/privacy');
  await expect(page).toHaveTitle('Privacy | Umiya Florist');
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
  const submit = form.getByRole('button', { name: 'Send your inquiry', exact: true });
  await submit.click();
  const confirmation = page.getByRole('dialog', { name: 'Inquiry sent', exact: true });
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
  const opener = page.getByRole('button', { name: 'View wedding gallery', exact: true });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Weddings gallery', exact: true });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const first = dialog.getByRole('button', { name: 'Open weddings photo 1', exact: true });
  if (await first.count()) {
    await first.click();
    await expect(dialog.getByRole('status')).toContainText('Photo 1 of');
    await dialog.getByRole('button', { name: 'Back to gallery', exact: true }).click();
    await expect(first).toBeFocused();
  } else await expect(dialog).toContainText('Photos for this occasion are being gathered');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await page.getByRole('button', { name: 'Balloon Decorations', exact: true }).click();
  await page.getByRole('button', { name: 'View balloon decoration gallery', exact: true }).click();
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
        name: kind === 'daily' ? 'Enquire about daily flowers' : 'Plan your event',
        exact: true,
      })
      .click();
    const dialog = page.locator('.inquiry-dialog[open]');
    const send = dialog.getByRole('button', { name: 'Send your inquiry', exact: true });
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
      await dialog.getByLabel('Preferred contact', { exact: true }).selectOption('Phone');
      const guests = dialog.getByLabel('Expected guests');
      await guests.fill('25');
      await guests.pressSequentially('eabc');
      await expect(guests).toHaveValue('25');
      await dialog.getByLabel('Approximate budget (₹)').fill('2500.50');
    }
    const email = dialog.getByLabel('Email (optional)', { exact: true });
    for (const invalidEmail of [
      'name@gmail',
      'name@@example.com',
      'name..test@example.com',
      'name@example..com',
    ]) {
      await email.fill(invalidEmail);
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
    await expect(page.getByRole('dialog', { name: 'Inquiry sent', exact: true })).toBeVisible();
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
            budget: '2500.50',
          }),
    });
  });
}

test('occasion text and image switch together and the latest click wins on a slow connection', async ({
  page,
}) => {
  let releaseBirthday!: () => void;
  let releaseEngagement!: () => void;
  const birthdayGate = new Promise<void>((resolve) => {
    releaseBirthday = resolve;
  });
  const engagementGate = new Promise<void>((resolve) => {
    releaseEngagement = resolve;
  });
  let birthdayRequested = false;
  let engagementRequested = false;
  await page.route('**/_next/image?*', async (route) => {
    const source = new URL(route.request().url()).searchParams.get('url') || '';
    if (source.includes('birthday-banner-wide')) {
      birthdayRequested = true;
      await birthdayGate;
    }
    if (source.includes('engagement-banner')) {
      engagementRequested = true;
      await engagementGate;
    }
    await route.continue();
  });
  try {
    await page.goto('/?intro=0');
    const banner = page.locator('.event-feature');
    await banner.scrollIntoViewIfNeeded();
    await banner.locator('img').evaluate((image: HTMLImageElement) => image.decode());
    await page.getByRole('button', { name: 'Birthdays', exact: true }).click();
    await expect.poll(() => birthdayRequested).toBe(true);
    await expect(banner.getByRole('heading')).toContainText('Weddings,');
    await expect(banner.locator('img')).toHaveAttribute('alt', 'Weddings floral decoration');
    await page.getByRole('button', { name: 'Engagements', exact: true }).click();
    await expect.poll(() => engagementRequested).toBe(true);
    await expect(banner.getByRole('heading')).toContainText('Weddings,');
    releaseEngagement();
    await expect(banner.getByRole('heading')).toContainText('Engagements,');
    await expect(banner.locator('img')).toHaveAttribute('alt', 'Engagements floral decoration');
    expect(
      await banner
        .locator('img')
        .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true);
    releaseBirthday();
    await expect
      .poll(() =>
        page.evaluate(() =>
          performance
            .getEntriesByType('resource')
            .some((entry) => entry.name.includes('birthday-banner-wide')),
        ),
      )
      .toBe(true);
    await expect(banner.getByRole('heading')).toContainText('Engagements,');
    await expect(page.getByRole('button', { name: 'Engagements', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'Weddings', exact: true }).click();
    await expect(banner.getByRole('heading')).toContainText('Weddings,');
    expect(
      await banner
        .locator('img')
        .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true);
  } finally {
    releaseBirthday();
    releaseEngagement();
  }
});

test('a failed occasion photo keeps the current banner and can be retried', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route('**/_next/image?*', async (route) => {
    const source = new URL(route.request().url()).searchParams.get('url') || '';
    if (source.includes('birthday-banner-wide') && ++requests === 1) {
      await gate;
      await route.abort();
    } else await route.continue();
  });
  try {
    await page.goto('/?intro=0');
    const banner = page.locator('.event-feature');
    await page.getByRole('button', { name: 'Birthdays', exact: true }).click();
    release();
    await expect(banner.getByRole('status')).toContainText('Please select the occasion again');
    await expect(banner.getByRole('heading')).toContainText('Weddings,');
    await page.getByRole('button', { name: 'Birthdays', exact: true }).click();
    await expect(banner.getByRole('heading')).toContainText('Birthdays,');
    await expect(banner.getByRole('status')).toHaveCount(0);
    expect(
      await banner
        .locator('img')
        .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true);
  } finally {
    release();
  }
});

test('responsive occasion cards keep background photos behind readable copy without overflow', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Mobile layout regression');
  for (const width of [320, 431, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/?intro=0');
    const tabs = page.locator('.event-tabs button');
    const names = await tabs.allTextContents();
    expect(names).toHaveLength(9);
    const banner = page.locator('.event-feature');
    for (const name of names) {
      await page.getByRole('button', { name: name.trim(), exact: true }).click();
      await expect(banner.locator('img')).toHaveAttribute(
        'alt',
        name.trim() + ' floral decoration',
      );
      await banner.locator('img').evaluate((image: HTMLImageElement) => image.decode());
      const layout = await banner.evaluate((card) => {
        const photo = card.querySelector('img')!;
        const frame = card.querySelector('.section-image-viewport')!.getBoundingClientRect();
        const copy = card.querySelector('.event-feature-copy')!.getBoundingClientRect();
        return {
          fit: getComputedStyle(photo).objectFit,
          brightness: getComputedStyle(photo).filter,
          background: frame.top <= copy.top && frame.bottom >= copy.bottom - 1,
          inside: frame.left >= 0 && frame.right <= innerWidth,
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      expect(layout).toEqual({
        fit: 'cover',
        brightness: width <= 700 ? 'brightness(0.8)' : 'brightness(0.6)',
        background: true,
        inside: true,
        overflow: false,
      });
    }
  }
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
      await expect(header.getByRole('link', { name: 'Let’s talk flowers' })).toBeVisible();
    await menu.click();
    const dialog = page.getByRole('dialog', { name: 'Navigation', exact: true });
    await expect(dialog).toBeVisible();
    for (const name of [
      'Home',
      'About',
      'Pooja Flowers',
      'Decorations',
      'Testimonials',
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
