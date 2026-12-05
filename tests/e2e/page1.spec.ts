import { test, expect } from '@playwright/test';

test('Restored typography fits all requested viewports and preserves card artwork', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?intro=0');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByText('01 / THE FLORAL EDIT', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Made with feeling', { exact: false })).toHaveCount(1);
  const imageSources = await page
    .locator('.decoration-card-image')
    .evaluateAll((images) => images.map((image) => image.getAttribute('src')));
  const gradient = await page
    .locator('.decoration-card-overlay')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundImage);
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await expect(page.locator('.hero-copy > p')).toHaveCSS('font-size', '14px');
    await expect(page.locator('.hero-actions > a').first()).toHaveCSS(
      'font-size',
      width <= 700 ? '13px' : '12px',
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `${width}px horizontal overflow`,
    ).toBe(true);
    const visibleTextFits = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.site-header a,.hero-actions a,.mobile-dock .dock-item,.footer-nav a',
        ),
      ].every((el) => {
        const r = el.getBoundingClientRect(),
          s = getComputedStyle(el);
        return (
          !r.width ||
          !r.height ||
          s.display === 'none' ||
          (r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth + 2)
        );
      }),
    );
    expect(visibleTextFits, `${width}px navigation and actions fit`).toBe(true);
    const card = page.locator('.decoration-card').first();
    await card.focus();
    expect(
      await card.evaluate((el) => {
        const bounds = el.getBoundingClientRect();
        return [...el.querySelectorAll('h3,p,.button')].every((child) => {
          const r = child.getBoundingClientRect();
          return (
            r.top >= bounds.top &&
            r.bottom <= bounds.bottom &&
            r.left >= bounds.left &&
            r.right <= bounds.right &&
            child.scrollWidth <= child.clientWidth + 2
          );
        });
      }),
      `${width}px card content fits`,
    ).toBe(true);
    await expect(page.locator('.decoration-card-overlay').first()).toHaveCSS(
      'background-image',
      gradient,
    );
  }
  expect(
    await page
      .locator('.decoration-card-image')
      .evaluateAll((images) => images.map((image) => image.getAttribute('src'))),
  ).toEqual(imageSources);
  await expect(
    page.getByRole('link', { name: 'Explore Our Occasions', exact: true }),
  ).toBeAttached();
  await expect(page.getByRole('button', { name: 'Send Your Inquiry', exact: true })).toBeAttached();
  await expect(
    page.getByRole('link', { name: 'View Wedding Gallery', exact: true }),
  ).toBeAttached();
  expect(errors).toEqual([]);
});
