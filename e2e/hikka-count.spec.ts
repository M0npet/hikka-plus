/*
 * E2E: лічильник Hikka = кількість розділів по порядку (MK 2026-11-30, «Берсерк»: пролог 0.01–0.16, у Hikka 14 = перші 14).
 * Тайтл на Zenko: пролог 0.01–0.04, потім 1–3. Віджет Hikka на сторінці каже «3» → відмічені 0.01–0.03, а не пролог + 1–3.
 */
import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const ZENKO_ID = '778';
const SEP = '@#%&;№%#&**#!@';
const NUMS = ['0.01', '0.02', '0.03', '0.04', '1', '2', '3'];

let context: BrowserContext;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  await context.route(/api\.zenko\.online\//, (route) => {
    const u = new URL(route.request().url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(body),
      });
    if (u.pathname === `/titles/${ZENKO_ID}/chapters`)
      return json(
        NUMS.map((n, i) => ({ id: 600 + i, name: `1${SEP}${n}${SEP}`, titleId: Number(ZENKO_ID), isPublished: true })),
      );
    return json({ error: 'not found' }, 404);
  });
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(
    ([slug, zid]) =>
      chrome.storage.local.set({
        [`hp:bind2:manga:${slug}`]: {
          active: null,
          links: {
            zenko: { remoteId: zid, title: 'Тестова манґа', url: `https://zenko.online/titles/${zid}`, manual: true },
          },
          teams: {},
          misses: {},
        },
      }),
    [MANGA, ZENKO_ID],
  );
});

test.afterAll(async () => {
  await context?.close();
});

test('у Hikka 3 → відмічені перші 3 по порядку (пролог 0.01–0.03), далі — 0.04', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const rows = page.locator('hikka-plus-chapters [role=listitem]');
  await expect(rows).toHaveCount(NUMS.length, { timeout: 20_000 });
  // Віджет Hikka «у списку»: 3 розділи (міст шле це з кешу readGet).
  await page.evaluate((slug) => {
    const send = () =>
      document.dispatchEvent(new CustomEvent('hikka-plus:read-count', { detail: `manga\n${slug}\n3` }));
    send();
    document.addEventListener('hikka-plus:read-count-req', send);
  }, MANGA);
  const block = page.locator('hikka-plus-chapters');
  await expect(block).toContainText('Прочитано 3 з 7', { timeout: 10_000 });
  await expect(block).toContainText('далі: розділ 0.04');
});
