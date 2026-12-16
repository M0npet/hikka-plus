/*
 * Каталог VOC-ALL до 0.8.8 лежав у storage.local (`hp:voc` — {fetched, tried, data}); тепер — у IndexedDB фону
 * (src/voc/voc-store.ts). Старий ключ переноситься один раз: блок «Українською» показує ті самі дані без нового
 * завантаження файлу, старого ключа більше немає, час — у `hp:vocAt`.
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, hits, installMock, mockState } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const FILE = 'GET drbryanman.github.io/VOC-ALL/data/fallback/hikka_tiny.json';

let context: BrowserContext;
let sw: Worker;

test.beforeAll(async () => {
  // Файл недоступний: показати можна лише перенесене.
  mockState.voc = null;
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

test('старий каталог зі storage.local переїжджає в IndexedDB і показується без нового завантаження', async () => {
  const before = hits.get(FILE) ?? 0;
  await sw.evaluate(
    ([slug]) =>
      chrome.storage.local.set({
        'hp:voc': {
          fetched: Date.now(),
          tried: Date.now(),
          data: {
            v: 1,
            at: '2026-12-01T10:00:00',
            teams: { '1': ['Стара команда', null] },
            anime: { [slug!]: { id: 7, r: [{ id: 70, t: [1], s: 'Завершено', e: '3', d: 1 }] } },
          },
        },
      }),
    [SLUG],
  );
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const voc = page.locator(':is(hikka-plus-voc, hikka-plus-voc-side) .hp-voc');
  await expect(voc.locator('.hp-voc__row')).toHaveCount(1, { timeout: 15_000 });
  await expect(voc.locator('.hp-voc__row').first()).toContainText('Стара команда');
  const left = await sw.evaluate(() => chrome.storage.local.get(['hp:voc', 'hp:vocAt']));
  expect(left['hp:voc']).toBeUndefined();
  expect((left['hp:vocAt'] as { fetched: number }).fetched).toBeGreaterThan(0);
  expect((hits.get(FILE) ?? 0) - before).toBe(0);
  await page.close();
});
