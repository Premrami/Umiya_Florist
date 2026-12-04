import { test, expect } from '@playwright/test';
import { DEFAULT_WHATSAPP_MESSAGE, whatsappMessage } from '../../src/lib/whatsapp';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

function checkWhatsApp(href: string | null, message = DEFAULT_WHATSAPP_MESSAGE) {
  expect(href).toBeTruthy();
  const url = new URL(href!);
  expect(url.origin + url.pathname).toBe('https://wa.me/919624134939');
  expect(url.searchParams.get('text')).toBe(message);
}

test('hero, contact section and every service use the correct encoded WhatsApp enquiry', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?intro=0');
  const quote = page.getByRole('link', { name: 'Get a Free Quote on WhatsApp', exact: true });
  checkWhatsApp(await quote.getAttribute('href'));
  checkWhatsApp(
    await page.getByRole('link', { name: 'WhatsApp enquiry', exact: true }).getAttribute('href'),
  );
  expect(await quote.getAttribute('target')).toBe('_blank');
  checkWhatsApp(await page.locator('.contact-whatsapp-link').getAttribute('href'));
  const names = await page.locator('.event-tabs button').allTextContents();
  for (const name of names) {
    await page.getByRole('button', { name: name.trim(), exact: true }).click();
    const action = page.getByRole('link', {
      name: `Enquire about ${name.trim()} on WhatsApp`,
      exact: true,
    });
    await expect(action).toBeVisible();
    checkWhatsApp(await action.getAttribute('href'), whatsappMessage(name.trim()));
    await expect(page.locator('.occasion-actions > *')).toHaveCount(2);
  }
  // Mock WhatsApp instead of contacting or messaging the real business during verification.
  await page
    .context()
    .route('https://wa.me/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>WhatsApp link test</h1>' }),
    );
  const popupReady = page.waitForEvent('popup');
  await quote.click();
  const popup = await popupReady;
  await popup.waitForLoadState('domcontentloaded');
  checkWhatsApp(popup.url());
  await popup.close();
  expect(errors).toEqual([]);
});

test('header WhatsApp stays usable without adding mobile contacts or changing navigation', async ({
  page,
}) => {
  await page.goto('/?intro=0');
  const floating = page.locator('.whatsapp-floating');
  await expect(page.locator('.mobile-contact-bar')).toHaveCount(0);
  for (const width of [320, 390, 431, 600, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const headerAction = page.getByRole('link', { name: 'WhatsApp enquiry', exact: true });
    await expect(headerAction).toBeVisible();
    checkWhatsApp(await headerAction.getAttribute('href'));
    expect(
      await headerAction.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const logo = document.querySelector('.site-header .wordmark')!.getBoundingClientRect();
        return r.left >= logo.right && r.right <= innerWidth && r.height > 0;
      }),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (width <= 1050) {
      await expect(floating).toBeHidden();
    } else {
      await expect(floating).toBeVisible();
      await floating.focus();
      await expect(floating.locator('.whatsapp-tooltip')).toBeVisible();
    }
    if (width <= 459) {
      const dock = page.getByRole('navigation', { name: 'Mobile navigation' });
      await expect(dock).toBeVisible();
      await expect(dock.getByRole('link', { name: 'Home', exact: true })).toBeVisible();
    }
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    if (width > 1050) {
      expect(
        await floating.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return [...document.querySelectorAll('footer a')].every((link) => {
            const q = link.getBoundingClientRect();
            return q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom;
          });
        }),
      ).toBe(true);
    }
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  }
  // Existing event enquiry forms remain available and hide floating controls while open.
  await page.getByRole('button', { name: 'Plan your event', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Flower inquiry', exact: true })).toBeVisible();
  await expect(floating).toBeHidden();
});

test('public pages retain contact access while login and admin routes do not', async ({
  page,
}, info) => {
  await page.goto('/privacy');
  if (info.project.name === 'mobile') {
    await expect(page.locator('.whatsapp-floating')).toBeHidden();
    await expect(page.locator('.mobile-contact-bar')).toHaveCount(0);
  } else {
    await expect(page.locator('.whatsapp-floating')).toBeVisible();
  }
  await page.goto('/login');
  await expect(page.locator('.public-contact-controls')).toHaveCount(0);
  await page.goto('/admin');
  await expect(page.locator('.public-contact-controls')).toHaveCount(0);
});
