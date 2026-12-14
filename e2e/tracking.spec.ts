/*
 * E2E: за якими тайтлами стежимо (нові серії в озвучках і нові розділи). Крім переглянутого / прочитаного в нашому
 * плеєрі чи читалці — ще й відмічене на Hikka: серії з віджета «у списку» (міст, WATCH_COUNT_EVENT), розділи,
 * відмічені з лічильника Hikka (прогрес без `last`). Інакше тайтли, які дивляться чи читають деінде, без сповіщень.
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, SLUG, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let sw: Worker;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
});

test.afterAll(async () => {
  await context?.close();
});

const stored = (key: string, k: string) =>
  sw.evaluate(
    async ([key, k]) =>
      ((await chrome.storage.local.get(key))[key] as Record<string, unknown> | undefined)?.[k] ?? null,
    [key, k] as const,
  );

test('аніме: серії в нашому плеєрі не дивились, але на Hikka відмічено — стежимо', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await expect(page.locator('hikka-plus-watch .hp-watch__grid .hp-watch__ep').first()).toBeVisible({
    timeout: 15_000,
  });
  await page.waitForTimeout(800);
  expect(await stored('hp:dubs', SLUG)).toBeNull();
  // Віджет Hikka «у списку»: 3 серії (те саме шле міст із кешу Hikka).
  await page.evaluate(
    (slug) => document.dispatchEvent(new CustomEvent('hikka-plus:watch-count', { detail: `${slug}\n3\n1` })),
    SLUG,
  );
  await expect
    .poll(() => stored('hp:dubs', SLUG), { timeout: 10_000 })
    .toMatchObject({ n: expect.any(Number), seen: expect.any(Number) });
  await page.close();
});

test('манґа: розділи відмічено з лічильника Hikka (без нашої читалки) — стежимо', async () => {
  const key = `manga:${MANGA}`;
  await sw.evaluate(
    (k) =>
      chrome.storage.local.set({
        [`hp:progress2:${k}`]: {
          last: null,
          chapters: { '1': { pos: 1, read: true, at: Date.now() } },
          updatedAt: Date.now(),
        },
      }),
    key,
  );
  const page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  await expect(page.locator('hikka-plus-read-button .hp-read')).toBeEnabled({ timeout: 20_000 });
  await expect.poll(() => stored('hp:chaps', key), { timeout: 10_000 }).toMatchObject({ s: 'uamanga' });
  await page.close();
});
