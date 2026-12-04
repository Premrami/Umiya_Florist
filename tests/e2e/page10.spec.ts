import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('contact consent stays optional, unchecked by default, and is submitted accurately', async ({
  page,
}) => {
  const submissions: Record<string, unknown>[] = [];
  await page.route('**/api/public/inquiries', (route) => {
    submissions.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { received: true } });
  });
  await page.goto('/?intro=0');
  const form = page.locator('#contact .inquiry-form');
  await expect(form.getByRole('link', { name: 'Privacy notice', exact: true })).toHaveAttribute(
    'href',
    '/privacy',
  );
  for (const consent of [false, true]) {
    const checkbox = form.locator('input[name="marketing_consent"]');
    await expect(checkbox).not.toBeChecked();
    await form.getByLabel('Your name', { exact: true }).fill('Consent browser fixture');
    await form.getByLabel('Phone number', { exact: true }).fill('+12025550128');
    await form
      .getByLabel('What can we create for you?', { exact: true })
      .fill('Test only; do not contact or send a real message.');
    if (consent) await checkbox.check();
    await form.getByRole('button', { name: 'Send your inquiry', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Inquiry sent', exact: true });
    await expect(dialog).toBeVisible();
    expect(submissions.at(-1)?.marketing_consent).toBe(consent);
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(checkbox).not.toBeChecked();
  }
  expect(submissions).toHaveLength(2);
});

test('contact submit keeps its style with auto desktop width and full mobile width', async ({
  page,
}) => {
  await page.goto('/?intro=0');
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const result = await page.locator('#contact .inquiry-form').evaluate((form) => {
      const button = form.querySelector<HTMLButtonElement>(':scope > .button')!;
      const f = form.getBoundingClientRect(),
        b = button.getBoundingClientRect(),
        css = getComputedStyle(form);
      return {
        width: b.width,
        available: form.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
        left: b.left - f.left - parseFloat(css.borderLeftWidth) - parseFloat(css.paddingLeft),
        radius: getComputedStyle(button).borderRadius,
      };
    });
    expect(Math.abs(result.left)).toBeLessThan(1);
    expect(result.radius).toBe('8px');
    if (width <= 700) expect(Math.abs(result.width - result.available)).toBeLessThan(1);
    else expect(result.width).toBeLessThan(result.available - 20);
  }
});

test('footer groups, icon contact links and public login visibility match Page 10', async ({
  page,
}) => {
  await page.goto('/?intro=0');
  const footer = page.locator('footer');
  const explore = footer
    .locator('.footer-link-group')
    .filter({ has: page.locator('.footer-link-title', { hasText: /^Explore$/ }) });
  const flowers = footer
    .locator('.footer-link-group')
    .filter({ has: page.locator('.footer-link-title', { hasText: 'Flowers & occasions' }) });
  const expected = ['#home', '#about'];
  if (await page.locator('#testimonials').count()) expected.push('#testimonials');
  expected.push('#contact');
  expect(
    await explore.locator('a').evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
  ).toEqual(expected);
  expect(
    await flowers.locator('a').evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
  ).toEqual(['#pooja', '#decorations']);
  await expect(footer.locator('.footer-top a')).toHaveCount(1);
  await expect(footer.locator('a[href="/login"]')).toHaveCount(0);
  await expect(footer.getByText('Back to top', { exact: false })).toHaveCount(0);
  const contact = footer.locator('.footer-contact');
  await expect(contact.locator('.lucide-map-pin')).toBeVisible();
  await expect(contact.locator('a[href="tel:+919624134939"] .lucide-phone')).toBeVisible();
  await expect(
    contact.locator('a[href="mailto:umiyaflorist@gmail.com"] .lucide-mail'),
  ).toBeVisible();
  await expect(
    contact.locator('a[href="https://www.instagram.com/_umiyaflorist/"] .lucide-instagram'),
  ).toBeVisible();
  await page.goto('/login');
  await expect(page.locator('.login-card')).toBeVisible();
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator('.public-contact-controls')).toHaveCount(0);
});

test('floating Back to Top appears after scrolling, matches WhatsApp and avoids fixed content', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?intro=0');
  const back = page.getByRole('button', { name: 'Back to top', exact: true });
  await expect(back).toHaveCount(0);
  await page.evaluate(() => scrollTo({ top: 350, behavior: 'instant' }));
  await expect(back).toHaveCount(0);
  await page.evaluate(() => scrollTo({ top: 450, behavior: 'instant' }));
  await expect(back).toBeVisible();
  await expect(back).toHaveAttribute('title', 'Back to top');
  await back.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(back).toHaveCount(0);
  for (const width of [320, 390, 768, 1024, 1051, 1100, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(back).toBeVisible();
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const controls = [
              ...document.querySelectorAll('.public-contact-controls .button'),
            ].filter((el) => getComputedStyle(el).display !== 'none');
            const rects = controls.map((el) => el.getBoundingClientRect());
            const overlap = (a: DOMRect, b: DOMRect) =>
              a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            if (rects.length === 2 && overlap(rects[0], rects[1])) return false;
            return rects.every(
              (r) =>
                r.left >= 0 &&
                r.right <= innerWidth &&
                r.bottom <= innerHeight &&
                [...document.querySelectorAll('footer a,.mobile-dock .dock-item')].every((el) => {
                  const q = el.getBoundingClientRect();
                  return !q.width || !q.height || !overlap(r, q);
                }),
            );
          }),
        { message: `Fixed controls clear footer and navigation at ${width}px` },
      )
      .toBe(true);
    if (width > 1050) {
      expect(
        await page.evaluate(() => {
          const back = getComputedStyle(document.querySelector('.back-to-top-floating')!);
          const whatsapp = getComputedStyle(document.querySelector('.whatsapp-floating')!);
          return ['width', 'height', 'backgroundColor', 'borderRadius', 'borderColor'].every(
            (key) =>
              back[key as keyof CSSStyleDeclaration] === whatsapp[key as keyof CSSStyleDeclaration],
          );
        }),
      ).toBe(true);
    }
  }
  await page.getByRole('button', { name: 'Plan your event', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Flower inquiry', exact: true })).toBeVisible();
  await expect(back).toBeHidden();
  await expect(page.locator('.whatsapp-floating')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Back to Top uses smooth motion normally and immediate motion for reduced-motion preference', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'Scroll preference regression');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const nativeScroll = window.scrollTo.bind(window);
    (window as Window & { scrollBehaviors?: string[] }).scrollBehaviors = [];
    window.scrollTo = (optionsOrX?: ScrollToOptions | number, y?: number) => {
      if (typeof optionsOrX === 'number') nativeScroll(optionsOrX, y ?? 0);
      else {
        if (optionsOrX?.behavior)
          (window as Window & { scrollBehaviors?: string[] }).scrollBehaviors!.push(
            optionsOrX.behavior,
          );
        nativeScroll(optionsOrX);
      }
    };
  });
  await page.goto('/?intro=0');
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await page.evaluate(() => scrollTo({ top: 650, behavior: 'instant' }));
    const back = page.getByRole('button', { name: 'Back to top', exact: true });
    await expect(back).toBeVisible();
    await back.click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    expect(
      await page.evaluate(() =>
        (window as Window & { scrollBehaviors?: string[] }).scrollBehaviors!.at(-1),
      ),
    ).toBe(reduced ? 'instant' : 'smooth');
  }
});
