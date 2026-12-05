import { test, expect } from '@playwright/test';

test('floral marquee keeps a seamless constant-speed loop without controls or hover pauses', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?intro=0');
  await page.evaluate(() => document.fonts.ready);
  const strip = page.locator('.ribbon');
  const track = strip.locator('.ribbon-track');
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.mouse.move(0, 0);
    await expect(strip).toHaveCSS('font-size', width <= 700 ? '11px' : '12px');
    await expect(strip).toHaveCSS('padding-top', '24px');
    await expect(strip).toHaveCSS('padding-bottom', '24px');
    await expect(strip.locator('.ribbon-flower').first()).toHaveCSS(
      'width',
      width <= 700 ? '16px' : '18px',
    );
    await expect
      .poll(() =>
        strip.evaluate((el) => {
          const groups = el.querySelectorAll('.ribbon-group');
          const a = groups[0].getBoundingClientRect(),
            b = groups[1].getBoundingClientRect();
          const window = el.querySelector('.ribbon-window')!.getBoundingClientRect();
          const track = el.querySelector('.ribbon-track')!;
          const duration = parseFloat(getComputedStyle(track).animationDuration);
          return (
            Math.abs(a.width - b.width) < 0.1 &&
            Math.abs(a.right - b.left) < 0.1 &&
            a.width >= window.width &&
            Math.abs(a.width / duration - 32) < 0.1
          );
        }),
      )
      .toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await strip.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await expect(track).toHaveCSS('animation-play-state', 'running');
  await strip.hover();
  await expect(track).toHaveCSS('animation-play-state', 'running');
  await strip.locator('.ribbon-window').focus();
  await expect(track).toHaveCSS('animation-play-state', 'running');
  await expect(strip.getByRole('button')).toHaveCount(0);
  expect(
    await strip.evaluate((el) => {
      const track = el.querySelector('.ribbon-track')!,
        animation = track.getAnimations()[0];
      animation.pause();
      animation.currentTime = 0;
      const start = track.querySelector('.ribbon-group > span')!.getBoundingClientRect().left;
      animation.currentTime = Number(animation.effect!.getTiming().duration) - 0.01;
      const finish = track
        .querySelectorAll('.ribbon-group')[1]
        .firstElementChild!.getBoundingClientRect().left;
      animation.play();
      return Math.abs(start - finish) < 1;
    }),
  ).toBe(true);
  await expect(
    strip.locator('.ribbon-group:not([aria-hidden]) > span:not([aria-hidden])'),
  ).toHaveCount(4);
  await expect(strip.locator('.ribbon-group[aria-hidden="true"]')).toHaveCount(1);
  expect(await strip.textContent()).not.toMatch(/[✳✶★☆•]/);
  await expect(strip).toHaveCSS('background-color', 'rgb(17, 17, 17)');
  await expect(strip.locator('.ribbon-flower').first()).toHaveCSS('color', 'rgb(184, 138, 120)');
  expect(errors).toEqual([]);
});

test('reduced motion keeps original service text available without animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?intro=0');
  const strip = page.locator('.ribbon');
  await expect(strip.locator('.ribbon-track')).toHaveCSS('animation-name', 'none');
  await expect(strip.locator('.ribbon-window')).toHaveCSS('overflow-x', 'auto');
  await expect(strip.locator('.ribbon-group[aria-hidden="true"]')).toBeHidden();
  await expect(strip.getByRole('button')).toHaveCount(0);
  await strip.locator('.ribbon-window').focus();
  await strip.locator('.ribbon-window').press('End');
  await expect(
    strip.locator('.ribbon-group:not([aria-hidden]) > span:not([aria-hidden])').last(),
  ).toBeInViewport();
});

test('framework favicon and Apple touch declarations reference public icon assets', async ({
  page,
  request,
}) => {
  await page.goto('/?intro=0');
  const links = await page
    .locator('link[rel="icon"],link[rel="apple-touch-icon"]')
    .evaluateAll((els) =>
      els.map((el) => ({
        rel: el.getAttribute('rel'),
        href: el.getAttribute('href')!,
        sizes: el.getAttribute('sizes'),
      })),
    );
  expect(new Set(links.map((link) => link.href)).size).toBe(links.length);
  expect(links.filter((link) => link.rel === 'apple-touch-icon')).toHaveLength(1);
  expect(links.find((link) => link.rel === 'apple-touch-icon')?.sizes).toBe('180x180');
  for (const link of links) {
    const response = await request.get(link.href);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toMatch(/image\//);
  }
  const ico = await request.get('/favicon.ico');
  const bytes = await ico.body();
  expect(bytes.readUInt16LE(0)).toBe(0);
  expect(bytes.readUInt16LE(2)).toBe(1);
  expect([bytes[6], bytes[22], bytes[38]]).toEqual([16, 32, 48]);
  await expect(page).toHaveTitle('Umiya Florist | Wedding & Event Flower Decoration');
  await expect(page.locator('header .brand-logo')).toHaveAttribute('src', /umiya-florist-logo/);
  await expect(page.locator('footer .brand-logo')).toHaveAttribute('src', /umiya-florist-logo/);
});
