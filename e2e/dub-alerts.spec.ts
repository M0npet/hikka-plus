/*
 * E2E частота фонових перевірок: «Нові серії в озвучках» (типово 30 хв, «Плеєр») і «Нові розділи» (типово 1 год,
 * «Читалка») — вибір перестворює будильник фону (`hp-dubs`, `hp-chaps`) з новим періодом.
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let sw: Worker;
let id: string;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  id = new URL(sw.url()).host;
});

test.afterAll(async () => {
  await context?.close();
});

const period = () => sw.evaluate(async () => (await chrome.alarms.get('hp-dubs'))?.periodInMinutes ?? 0);

test('частота перевірки: типово 30 хв, вибір перестворює будильник', async () => {
  await expect.poll(period).toBe(30);

  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#player`);
  const field = p.locator('[data-k="Як часто перевіряти"]');
  await expect(field.getByRole('radio', { name: '30 хв' })).toHaveAttribute('aria-checked', 'true');

  await field.getByRole('radio', { name: '15 хв' }).click();
  await expect.poll(period).toBe(15);
  expect(await sw.evaluate(async () => (await chrome.storage.local.get('hp:dubPrefs'))['hp:dubPrefs'].every)).toBe(15);

  await field.getByRole('radio', { name: '3 год' }).click();
  await expect.poll(period).toBe(180);
  await p.close();
});

const chapPeriod = () => sw.evaluate(async () => (await chrome.alarms.get('hp-chaps'))?.periodInMinutes ?? 0);

test('«Нові розділи»: типово раз на годину, вибір перестворює будильник', async () => {
  await expect.poll(chapPeriod).toBe(60);
  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#reader`);
  const field = p.locator('[data-k="Як часто перевіряти"]');
  await expect(field.getByRole('radio', { name: '1 год' })).toHaveAttribute('aria-checked', 'true');
  await field.getByRole('radio', { name: '30 хв' }).click();
  await expect.poll(chapPeriod).toBe(30);
  // Озвучки — свій будильник, не зачепили.
  expect(await period()).toBe(180);
  await p.close();
});

test('перевірка: команда з Mikai і команда лише з AnimeON — нові серії записано одразу', async () => {
  // Свої маршрути поверх усього: Mikai віддає команду А (5 серій), тайтлу Б на Mikai немає — команда Б лише на AnimeON (7).
  await context.route('https://api.mikai.me/public/v1/anime/hikka:show-a/player', (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        result: {
          releases: [
            {
              kind: 'voice',
              teams: [{ name: 'Команда А' }],
              episodes: [1, 2, 3, 4, 5].map((number) => ({ number, sources: [{ provider: 'moon' }] })),
            },
          ],
        },
      }),
    }),
  );
  await context.route('https://api.mikai.me/public/v1/anime/hikka:show-c/player', (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        result: {
          releases: [
            {
              kind: 'voice',
              teams: [{ name: 'Команда А' }],
              episodes: [1, 2, 3, 4, 5].map((number) => ({ number, sources: [{ provider: 'moon' }] })),
            },
          ],
        },
      }),
    }),
  );
  await context.route('https://api.mikai.me/public/v1/anime/hikka:show-b/player', (r) => r.fulfill({ status: 404 }));
  await context.route('https://animeon.club/api/player/42/translations', (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        translations: [
          { translation: { name: 'Інша', isSub: false }, player: [{ name: 'Moon', episodesCount: 12 }] },
          { translation: { name: 'Команда Б', isSub: false }, player: [{ name: 'Ashdi', episodesCount: 7 }] },
        ],
      }),
    }),
  );
  await sw.evaluate(async () => {
    const now = Date.now();
    await chrome.storage.local.set({
      'hp:dubs': {
        'show-a': { name: 'А', at: now, teams: { командаа: { tn: 'Команда А', n: 3, seen: 3, nu: now } } },
        'show-b': { name: 'Б', at: now, teams: { командаб: { tn: 'Команда Б', n: 6, seen: 6, nu: now, ao: 42 } } },
        // Лише плеєр Ashdi — серії Moon у Mikai не рахуються.
        'show-c': {
          name: 'В',
          at: now,
          pl: ['ashdi'],
          teams: { командаа: { tn: 'Команда А', n: 3, seen: 3, nu: now } },
        },
      },
      'hp:dubPrefs': { on: true, badge: true, notify: false, every: 180 },
    });
  });
  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#player`);
  await p.getByRole('button', { name: 'Перевірити зараз' }).click();
  const dubs = () =>
    sw.evaluate(async () => {
      type T = { ck?: number; teams: Record<string, { n: number; nf?: number }> };
      const m = (await chrome.storage.local.get('hp:dubs'))['hp:dubs'] as Record<string, T>;
      return Object.fromEntries(
        Object.entries(m).map(([k, v]) => [
          k,
          [Object.values(v.teams)[0].n, Object.values(v.teams)[0].nf ?? 0, !!v.ck],
        ]),
      );
    });
  // Новина починається з наступного після прочитаного (nf); show-c не виріс — у плеєрі Ashdi серій немає.
  await expect
    .poll(dubs, { timeout: 15_000 })
    .toEqual({ 'show-a': [5, 4, true], 'show-b': [7, 7, true], 'show-c': [3, 0, true] });
  expect(await sw.evaluate(() => chrome.action.getBadgeText({}))).toBe('3');
  // Фільтр «лише субтитри»: озвучки не рахуються ні в значку, ні в перевірці.
  await sw.evaluate(() =>
    chrome.storage.local.set({ 'hp:dubPrefs': { on: true, badge: true, notify: false, every: 180, kind: 'sub' } }),
  );
  await expect.poll(() => sw.evaluate(() => chrome.action.getBadgeText({}))).toBe('');
  await p.close();
});
