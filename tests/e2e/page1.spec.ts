import { test, expect } from '@playwright/test';

test('Restored typography fits requested viewports and preserves card artwork', async ({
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
    .evaluateAll((images) =>
      images.map((image) =>
        new URL(image.getAttribute('src')!, location.origin).searchParams.get('url'),
      ),
    );
  const gradient = await page
    .locator('.decoration-card-overlay')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundImage);
  for (const [width, height] of [
    [2560, 1440],
    [1920, 1080],
    [1680, 1050],
    [1600, 900],
    [1440, 900],
    [1366, 768],
    [1280, 800],
    [1024, 768],
    [834, 1194],
    [768, 1024],
    [430, 932],
    [414, 896],
    [390, 844],
    [375, 812],
    [360, 800],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('/?intro=0');
    await page.evaluate(() => document.fonts.ready);
    const sizes = await page.evaluate(() => ({
      copy: parseFloat(getComputedStyle(document.querySelector('.hero-copy > p')!).fontSize),
      button: parseFloat(getComputedStyle(document.querySelector('.hero-actions > a')!).fontSize),
      input: parseFloat(getComputedStyle(document.querySelector('#contact input')!).fontSize),
    }));
    expect(sizes.copy).toBe(14);
    expect(sizes.button).toBe(width <= 700 ? 13 : 12);
    expect(sizes.input).toBe(16);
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
      .evaluateAll((images) =>
        images.map((image) =>
          new URL(image.getAttribute('src')!, location.origin).searchParams.get('url'),
        ),
      ),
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
