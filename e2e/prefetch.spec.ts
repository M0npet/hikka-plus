/*
 * Передзавантаження з карток (MK 2026-12-01): плашка «▶ N нових розділів» і український постер манґи — без заходу на тайтл,
 * мінімум запитів (пошук Zenko + розділи, обкладинка з пошуку), повторно — без запитів; картка поза екраном — лише коли докрутили.
 */
import { chromium, expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, installMock } from './mock';
const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const svg = (c: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="14"><rect width="10" height="14" fill="${c}"/></svg>`;

test('картки манґи: плашка й постер без заходу на тайтл', async () => {
  const c = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(c);
  const hits: string[] = [];
  await c.route('https://hikka.io/poster.jpg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg('#336') }));
  await c.route('https://api.zenko.online/**', (r) => {
    const u = new URL(r.request().url());
    hits.push(u.pathname + u.search);
    const json = (b: unknown) =>
      r.fulfill({
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(b),
      });
    if (u.pathname === '/titles' && u.searchParams.get('name'))
      return json({
        data: [
          {
            id: 7,
            name: 'Тестова манґа',
            engName: 'Test Manga',
            coverImg: 'cov',
            category: 'MANGA',
            releaseYear: 2020,
          },
        ],
      });
    if (u.pathname === '/titles/7/chapters')
      return json(
        Array.from({ length: 5 }, (_, i) => ({
          id: 70 + i,
          name: `1@#%&;№%#&**#!@${i + 1}`,
          titleId: 7,
          isPublished: true,
          createdAt: 1,
        })),
      );
    return r.fulfill({ status: 404, body: '' });
  });
  await c.route('https://storage.zenko.online/**', (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: svg('#a36') }),
  );
  const sw = c.serviceWorkers()[0] ?? (await c.waitForEvent('serviceworker'));
  void sw;
  const page = await c.newPage();
  await page.goto('https://hikka.io/manga');
  await page.evaluate((slug) => {
    const d = document.createElement('div');
    d.innerHTML = `<div data-slot="aspect-ratio" style="position:relative;width:200px;height:280px"><a href="/manga/${slug}" style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%"></a></div>`;
    document.body.prepend(d);
  }, MANGA);
  // Знімок мосту: тайтл у «Читаю», прочитано 1.
  const send = () =>
    page.evaluate(
      (slug) =>
        document.dispatchEvent(
          new CustomEvent('hikka-plus:cards', {
            detail: JSON.stringify([[`manga:${slug}`, -1, 5, 'ongoing', 1, 'reading']]),
          }),
        ),
      MANGA,
    );
  await send();
  const badges = page.locator('hikka-plus-badges');
  await expect(badges).toContainText('4', { timeout: 20_000 });
  await expect(page.locator('hikka-plus-cover img')).toHaveAttribute('src', /storage\.zenko\.online\/cov.*width=480/, {
    timeout: 10_000,
  });
  await page.screenshot({ path: '/tmp/x-cards.png', clip: { x: 0, y: 0, width: 400, height: 320 } });
  // Повторний прохід (перезавантаження) — без нових запитів.
  const n = hits.length;
  await page.reload();
  await page.evaluate((slug) => {
    const d = document.createElement('div');
    d.innerHTML = `<div data-slot="aspect-ratio" style="position:relative;width:200px;height:280px"><a href="/manga/${slug}" style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%"></a></div>`;
    document.body.prepend(d);
  }, MANGA);
  await send();
  await expect(page.locator('hikka-plus-cover img')).toHaveCount(1, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  expect(hits.length).toBe(n);
  await c.close();
});

test('картка далеко внизу — лише коли докрутили', async () => {
  const c = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(c);
  const hits: string[] = [];
  await c.route('https://hikka.io/poster.jpg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg('#336') }));
  await c.route('https://api.zenko.online/**', (r) => {
    hits.push(r.request().url());
    return r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ data: [] }),
    });
  });
  const page = await c.newPage();
  await page.goto('https://hikka.io/manga');
  await page.evaluate((slug) => {
    const d = document.createElement('div');
    d.style.paddingTop = '4000px';
    d.innerHTML = `<div data-slot="aspect-ratio" style="position:relative;width:200px;height:280px"><a href="/manga/${slug}" style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%"></a></div>`;
    document.body.prepend(d);
  }, MANGA);
  await page.waitForTimeout(2500);
  expect(hits.length).toBe(0);
  await page.mouse.wheel(0, 3800);
  await expect.poll(() => hits.length, { timeout: 10_000 }).toBeGreaterThan(0);
  await c.close();
});

test('кривий постер manga.in.ua (og-картка) прибирається й підтягується знову', async () => {
  const c = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(c);
  await c.route('https://hikka.io/poster.jpg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg('#336') }));
  await c.route('https://api.zenko.online/**', (r) => {
    const u = new URL(r.request().url());
    const json = (b: unknown) =>
      r.fulfill({
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(b),
      });
    if (u.pathname === '/titles' && u.searchParams.get('name'))
      return json({
        data: [
          {
            id: 7,
            name: 'Тестова манґа',
            engName: 'Test Manga',
            coverImg: 'cov',
            category: 'MANGA',
            releaseYear: 2020,
          },
        ],
      });
    return r.fulfill({ status: 404, body: '' });
  });
  await c.route('https://storage.zenko.online/**', (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: svg('#a36') }),
  );
  await c.route('https://manga.in.ua/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg('#f0f') }));
  const sw = c.serviceWorkers()[0] ?? (await c.waitForEvent('serviceworker'));
  const key = `manga:${MANGA}`;
  await sw.evaluate(async (k) => {
    await chrome.storage.local.set({
      'hp:covers': {
        [k]: { u: 'https://manga.in.ua/uploads/og/19/24219-1bc150459e.jpg', s: 'mangainua', id: 'x', at: Date.now() },
      },
      'hp:prefetch': { [k]: Date.now() },
    });
  }, key);
  const page = await c.newPage();
  await page.goto('https://hikka.io/manga');
  await page.evaluate((slug) => {
    const d = document.createElement('div');
    d.innerHTML = `<div data-slot="aspect-ratio" style="position:relative;width:200px;height:280px"><a href="/manga/${slug}" style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%"></a></div>`;
    document.body.prepend(d);
  }, MANGA);
  await expect(page.locator('hikka-plus-cover img')).toHaveAttribute('src', /storage\.zenko\.online\/cov/, {
    timeout: 20_000,
  });
  const left = await sw.evaluate(async () =>
    JSON.stringify((await chrome.storage.local.get('hp:covers'))['hp:covers']),
  );
  expect(left).not.toContain('/uploads/og/');
  await c.close();
});
