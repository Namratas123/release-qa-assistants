import { expect, test } from '@playwright/test';

test('renders all 4 store cards, AI Connect elements, and MCP discovery link without page errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(page.locator('article.card')).toHaveCount(4);
  await expect(page.locator('aiconnect-search')).toHaveAttribute('mcp', '/api/mcp');
  await expect(page.locator('aiconnect-chat[variant="panel"]')).toHaveAttribute('mcp', '/api/mcp');
  await expect(page.locator('aiconnect-chat[variant="popup"]')).toHaveAttribute('mcp', '/api/mcp');
  await expect(page.locator('link[rel="mcp"]')).toHaveAttribute('href', '/mcp/server-card');
  expect(errors).toEqual([]);
});

test('switches all 5 locales and sets RTL for both Hebrew and Arabic', async ({ page }) => {
  await page.goto('/');
  const select = page.locator('#locale-select');

  for (const [locale, expectedDir] of [
    ['en', 'ltr'],
    ['fr', 'ltr'],
    ['he', 'rtl'],
    ['ar', 'rtl'],
    ['zh', 'ltr'],
  ]) {
    await select.selectOption(locale);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('html')).toHaveAttribute('dir', expectedDir);
    await expect(page.locator('aiconnect-search')).toHaveAttribute('locale', locale);
    await expect(page.locator('aiconnect-chat[variant="popup"]')).toHaveAttribute('locale', locale);
  }
});

test('toggles dark theme tokens cleanly', async ({ page }) => {
  await page.goto('/');
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-aic-theme', 'dark');
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(darkBg).not.toBe(lightBg);
});

test('has no horizontal overflow on 390px mobile viewport in LTR and Arabic RTL', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  for (const url of ['/?lang=en', '/?lang=ar']) {
    await page.goto(url);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow, `horizontal overflow at ${url}`).toBe(false);
  }
});

test('browser can reach /api/mcp and list tools over Streamable HTTP', async ({ page }) => {
  await page.goto('/');
  const toolNames = await page.evaluate(async () => {
    const res = await fetch('/api/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    const data = await res.json();
    return data.result.tools.map((t) => t.name);
  });
  expect(toolNames).toEqual(['list_stores', 'get_store_checklist', 'audit_release_readiness']);
});