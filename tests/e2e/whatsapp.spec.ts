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
  expect(await quote.getAttribute('target')).toBe('_blank');
  checkWhatsApp(await page.locator('.contact-whatsapp-link').getAttribute('href'));
  await page.getByRole('button', { name: 'View All Decorations', exact: true }).click();
  const cards = page.locator('.decoration-card');
  const names = await cards.locator('h3').allTextContents();
  expect(names).toHaveLength(9);
  for (const name of names) {
    const card = cards.filter({
      has: page.getByRole('heading', { name: name.trim(), exact: true }),
    });
    await card.focus();
    const action = page.getByRole('link', {
      name: `Enquire about ${name.trim()} on WhatsApp`,
      exact: true,
    });
    await expect(action).toBeVisible();
    checkWhatsApp(await action.getAttribute('href'), whatsappMessage(name.trim()));
    await expect(card.locator('.occasion-actions > *')).toHaveCount(2);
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

test('mobile header uses WhatsApp while tablet and desktop retain Contact', async ({ page }) => {
  await page.goto('/?intro=0');
  for (const width of [320, 390, 431, 600, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const headerAction = page.locator('.header-contact:visible');
    await expect(headerAction).toBeVisible();
    if (width <= 700) {
      await expect(headerAction).toHaveText('WhatsApp');
      checkWhatsApp(await headerAction.getAttribute('href'));
      await expect(headerAction).toHaveAttribute('target', '_blank');
    } else {
      await expect(headerAction).toHaveAttribute('href', '#contact');
      await expect(headerAction).not.toHaveAttribute('target');
      await expect(headerAction.locator('svg')).toHaveClass(/lucide-arrow-up-right/);
      await expect(headerAction).toHaveText(/Let’s Talk Flowers/);
    }
    await expect(page.locator('.mobile-contact-bar')).toHaveCount(0);
    const floating = page.locator('.whatsapp-floating');
    await expect(floating).toHaveCount(1);
    if (width > 1050) {
      await expect(floating).toBeVisible();
      checkWhatsApp(await floating.getAttribute('href'));
    } else await expect(floating).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (width <= 459) {
      const dock = page.getByRole('navigation', { name: 'Mobile navigation' });
      await expect(dock).toBeVisible();
      await expect(dock.getByRole('link', { name: 'Home', exact: true })).toBeVisible();
    }
    if (width > 700) {
      await headerAction.click();
      await expect(page.locator('#contact')).toBeInViewport();
    }
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  }
});

test('one floating WhatsApp icon appears on public desktop pages only', async ({ page }, info) => {
  for (const path of ['/?intro=0', '/this-page-does-not-exist', '/login', '/admin']) {
    await page.goto(path);
    await expect(page.locator('.mobile-contact-bar')).toHaveCount(0);
    const floating = page.locator('.whatsapp-floating');
    if (path === '/login' || path === '/admin') await expect(floating).toHaveCount(0);
    else {
      await expect(floating).toHaveCount(1);
      if (info.project.name === 'desktop') await expect(floating).toBeVisible();
      else await expect(floating).toBeHidden();
      checkWhatsApp(await floating.getAttribute('href'));
    }
  }
});
