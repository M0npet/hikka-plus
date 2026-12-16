/*
 * E2E: за якими тайтлами стежимо (нові серії в озвучках і нові розділи). Крім переглянутого / прочитаного в нашому
 * плеєрі чи читалці — ще й відмічене на Hikka: серії з віджета «у списку» (міст, WATCH_COUNT_EVENT), розділи,
 * відмічені з лічильника Hikka (прогрес без `last`). Інакше тайтли, які дивляться чи читають деінде, без сповіщень.
 * І всі тайтли списку «Дивлюсь» (знімок кешу Hikka): команда — найбільша озвучка, перша перевірка — лише відлік.
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { LONG, LONG_EPS, MANGA, SLUG, TEAM, installMock } from './mock';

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
    .poll(async () => Object.keys(((await stored('hp:dubs', SLUG)) as { teams?: object } | null)?.teams ?? {}).length, {
      timeout: 10_000,
    })
    .toBe(1);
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

test('аніме зі списку «Дивлюсь», не відкрите з розширенням: стежимо, перша перевірка — відлік, далі — нові серії', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await page.waitForTimeout(800);
  // Знімок кешу Hikka (міст): тайтл у «Дивлюсь».
  await page.evaluate(
    (slug) =>
      document.dispatchEvent(
        new CustomEvent('hikka-plus:cards', { detail: JSON.stringify([[slug, 26, 26, 'finished', 3, 'watching']]) }),
      ),
    LONG,
  );
  await expect.poll(() => stored('hp:dubs', LONG), { timeout: 10_000 }).toMatchObject({ teams: {}, auto: 1 });

  const id = sw.url().split('/')[2];
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  const check = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'hp-dubs', op: 'check' }));
  await check();
  // Відлік: усе, що вже вийшло, — побачене; команда й назва — від фону.
  const team = async () => {
    const t = (await stored('hp:dubs', LONG)) as { name: string; teams: Record<string, object> } | null;
    return t && { name: t.name, ...Object.values(t.teams)[0] };
  };
  await expect.poll(team).toMatchObject({ n: LONG_EPS, seen: LONG_EPS, tn: TEAM, name: expect.stringMatching(/\S/) });

  // Вийшла ще серія — нове.
  await context.route(`https://api.mikai.me/public/v1/anime/hikka:${LONG}/player`, (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        result: {
          releases: [
            {
              kind: 'voice',
              teams: [{ name: TEAM, avatar: null }],
              episodes: Array.from({ length: LONG_EPS + 1 }, (_, i) => ({
                number: i + 1,
                sources: [{ provider: 'fenix' }],
              })),
            },
          ],
        },
      }),
    }),
  );
  await check();
  await expect.poll(team).toMatchObject({ n: LONG_EPS + 1, seen: LONG_EPS, nf: LONG_EPS + 1 });
  await popup.close();
  await page.close();
});
