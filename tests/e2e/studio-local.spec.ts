import { test, expect } from '@playwright/test';
// Explicit opt-in: these tests must never sign in or write against the real Supabase project.
test.skip(process.env.STUDIO_LOCAL_FIXTURE !== '1', 'Requires isolated loopback Supabase fixture');
test.beforeEach(async ({ baseURL, request }) => {
  expect(baseURL).toMatch(/^http:\/\/127[.]0[.]0[.]1:321[02]$/);
  await request.post('http://127.0.0.1:3211/__fixture', { data: { resetLimits: true } });
});
const fixture = 'http://127.0.0.1:3211';
const paths = [
  'dashboard',
  'inquiries',
  'clients',
  'subscriptions',
  'deliveries',
  'events',
  'quotations',
  'invoices',
  'payments',
  'inventory',
  'cms',
  'media',
  'reports',
  'staff',
  'settings',
  'services',
  'portfolio',
  'testimonials',
  'faqs',
];
test('all Studio links, sessions, history, refresh, mobile menu and logout', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180000);
  expect(
    new URL(
      testInfo.project.use.baseURL ?? process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000',
    ).hostname,
  ).toBe('127.0.0.1');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('owner@example.test');
  await page.getByLabel('Password', { exact: true }).fill('local-fixture-password');
  await page.getByRole('button', { name: 'Enter your studio' }).click();
  await expect(page).toHaveURL(/admin\/dashboard$/);
  await expect(page.locator('.admin-heading h1')).toBeVisible();
  const documentLoads: string[] = [];
  page.on('request', (r) => {
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) documentLoads.push(r.url());
  });
  await request.post(fixture + '/__fixture', { data: {} });
  const timings: Record<string, number> = {};
  for (const path of paths.slice(1)) {
    if (testInfo.project.name === 'mobile')
      await page.getByRole('button', { name: 'More', exact: true }).click();
    const link = page
      .getByRole('navigation', { name: 'Studio sections' })
      .locator(`a[href="/admin/${path}"]`);
    const start = Date.now();
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/admin/${path}$`));
    await expect(page.locator('.admin-heading h1')).toBeVisible();
    await expect(page.getByText('Loading your records…', { exact: true })).toHaveCount(0);
    await expect(page.locator('.admin-alert')).toHaveCount(0);
    timings[path] = Date.now() - start;
    await expect(page.locator(`.admin-sidebar nav a[href="/admin/${path}"]`)).toHaveAttribute(
      'aria-current',
      'page',
    );
  }
  expect(documentLoads).toHaveLength(0);
  await page.goBack();
  await expect(page).toHaveURL(/admin\/testimonials$/);
  await page.goForward();
  await expect(page).toHaveURL(/admin\/faqs$/);
  await page.reload();
  await expect(page).toHaveURL(/admin\/faqs$/);
  await expect(page.locator('.admin-heading h1')).toBeVisible();
  const result = await (await request.get(fixture + '/__fixture')).json();
  console.log(
    JSON.stringify({
      project: testInfo.project.name,
      timings,
      authReads: result.calls.filter((c: { path: string }) => c.path === '/auth/v1/user').length,
    }),
  );
  // Also visit the three permission-protected modules hidden from the current sidebar.
  for (const path of ['catalog', 'social', 'marketing']) {
    await page.goto('/admin/' + path);
    await expect(page.locator('.admin-heading h1')).toBeVisible();
    await expect(page.locator('.admin-alert')).toHaveCount(0);
  }
  if (testInfo.project.name === 'mobile')
    await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/admin/clients');
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});

test('actual local enquiry RPC saves all details once and confirms idempotent retries', async ({
  page,
  request,
}) => {
  const initial = await (await request.get(fixture + '/__fixture')).json();
  let payload: Record<string, unknown> = {};
  let requests = 0;
  await page.route('**/api/public/inquiries', async (route) => {
    requests++;
    payload = route.request().postDataJSON();
    await new Promise((resolve) => setTimeout(resolve, 350));
    await route.continue();
  });
  await page.goto('/?intro=0#contact');
  const form = page.locator('#contact form');
  await form.getByLabel('Your name').fill('Local PostgreSQL Fixture');
  await form.getByLabel('Phone number').fill('+12025550123');
  await form
    .getByLabel('What can we create for you?')
    .fill('Local isolated enquiry only. Preserve all details.');
  await form.evaluate((form) => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await expect(form.getByRole('button', { name: /Sending/ })).toBeDisabled();
  await expect(page.getByRole('dialog', { name: 'Inquiry sent', exact: true })).toBeVisible();
  expect(requests).toBe(1);
  const before = Date.now();
  const retry = await request.post('/api/public/inquiries', {
    headers: { origin: 'http://127.0.0.1:3210' },
    data: payload,
  });
  expect(retry.status()).toBe(201);
  expect(await retry.json()).toEqual({ received: true });
  expect(retry.headers()['server-timing']).toMatch(/inquiry_db;dur=/);
  const final = await (await request.get(fixture + '/__fixture')).json();
  expect(final.saved - initial.saved).toBe(1);
  expect(final.queued - initial.queued).toBe(2);
  console.log(
    JSON.stringify({
      idempotentRetryMs: Date.now() - before,
      serverTiming: retry.headers()['server-timing'],
    }),
  );
});

test('temporary authentication outage retries without logging the owner out', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(30000);
  test.skip(
    process.env.PLAYWRIGHT_BASE_URL?.endsWith(':3212') === true,
    'Baseline redirects on transient auth failures',
  );
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('owner@example.test');
  await page.getByLabel('Password', { exact: true }).fill('local-fixture-password');
  await page.getByRole('button', { name: 'Enter your studio' }).click();
  await expect(page).toHaveURL(/admin\/dashboard$/);
  await request.post(fixture + '/__fixture', { data: { failRead: true } });
  try {
    if (testInfo.project.name === 'mobile')
      await page.getByRole('button', { name: 'More', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Studio sections' })
      .locator('a[href="/admin/clients"]')
      .click();
    await expect(page.getByRole('heading', { name: 'The studio could not load.' })).toBeVisible();
    await expect(page).toHaveURL(/admin\/clients$/);
  } finally {
    await request.post(fixture + '/__fixture', { data: {} });
  }
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('.admin-heading h1')).toHaveText('Clients');
});

test('client create, read, edit and archive survive tab changes', async ({ page }, testInfo) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('owner@example.test');
  await page.getByLabel('Password', { exact: true }).fill('local-fixture-password');
  await page.getByRole('button', { name: 'Enter your studio' }).click();
  await expect(page).toHaveURL(/admin\/dashboard$/);
  if (testInfo.project.name === 'mobile')
    await page.getByRole('button', { name: 'More', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Studio sections' })
    .locator('a[href="/admin/clients"]')
    .click();
  await page.getByRole('button', { name: 'Add client', exact: true }).click();
  let dialog = page.locator('dialog[open]');
  const name = 'Local Client ' + testInfo.project.name + Date.now();
  await dialog.getByLabel('Full name', { exact: true }).fill(name);
  await dialog.getByLabel('Phone (digits, country code)', { exact: true }).fill('+12025550123');
  await dialog.getByRole('combobox', { name: 'Customer type', exact: true }).selectOption('Other');
  await dialog.getByRole('combobox', { name: 'Status', exact: true }).selectOption('active');
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const row = page.locator('tr').filter({ hasText: name });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  dialog = page.locator('dialog[open]');
  await dialog.getByLabel('Area', { exact: true }).fill('Local test area');
  await dialog.getByRole('combobox', { name: 'Status', exact: true }).selectOption('archived');
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row).toContainText('Local test area');
  await expect(row).toContainText(/archived/i);
  if (testInfo.project.name === 'mobile')
    await page.getByRole('button', { name: 'More', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Studio sections' })
    .locator('a[href="/admin/inquiries"]')
    .click();
  await expect(page).toHaveURL(/admin\/inquiries$/);
  await page.goBack();
  await expect(page).toHaveURL(/admin\/clients$/);
  await expect(page.locator('tr').filter({ hasText: name })).toContainText('Local test area');
});
