/*
 * Підписка на нові серії з панелі плеєра (src/watch/notify-tool.tsx): вибір команди пише її під нагляд з відліком
 * (усе, що вже вийшло, — не нове), «Не сповіщати про цей тайтл» прибирає тайтл і не дає списку «Дивлюсь» додати його знову.
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, TEAM, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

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

const local = (key: string) => sw.evaluate(async (k) => (await chrome.storage.local.get(k))[k] ?? null, key);

test('плеєр: дзвіночок — підписатися на команду, «Не сповіщати» й повернути', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const right = page.locator('hikka-plus-watch .hp-watch__tools:not(.hp-watch__tools--left)');
  const bell = right.getByRole('button', { name: /^Сповіщення про нові серії/ });
  await expect(bell).toHaveCount(1, { timeout: 20_000 });
  await bell.dispatchEvent('click');
  const menu = right.getByRole('dialog', { name: 'Сповіщення про нові серії' });
  const team = menu.getByRole('menuitemcheckbox', { name: new RegExp(TEAM) });
  await expect(team).toHaveAttribute('aria-checked', 'false');
  await team.dispatchEvent('click');
  await expect(team).toHaveAttribute('aria-checked', 'true');
  // Під наглядом, з відліком: уже вийшлі серії побачені.
  const t = (await local('hp:dubs')) as Record<
    string,
    { teams: Record<string, { tn: string; n: number; seen: number }> }
  >;
  const x = Object.values(t[SLUG].teams)[0];
  expect(x.tn).toBe(TEAM);
  expect(x.n).toBeGreaterThan(0);
  expect(x.seen).toBe(x.n);
  await expect(bell).toHaveAttribute('aria-pressed', 'true');

  const off = menu.getByRole('menuitemcheckbox', { name: 'Не сповіщати про цей тайтл' });
  await off.dispatchEvent('click');
  await expect(off).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => local('hp:dubOff')).toEqual([SLUG]);
  await expect.poll(async () => ((await local('hp:dubs')) as Record<string, unknown>)[SLUG] ?? null).toBeNull();
  // Список «Дивлюсь» не повертає вимкнений тайтл.
  await page.evaluate(
    (slug) =>
      document.dispatchEvent(
        new CustomEvent('hikka-plus:cards', { detail: JSON.stringify([[slug, 12, 12, 'ongoing', 1, 'watching']]) }),
      ),
    SLUG,
  );
  await page.waitForTimeout(600);
  expect(((await local('hp:dubs')) as Record<string, unknown>)[SLUG] ?? null).toBeNull();

  await off.dispatchEvent('click');
  await expect.poll(() => local('hp:dubOff')).toEqual([]);
  await team.dispatchEvent('click');
  await expect
    .poll(
      async () =>
        Object.keys(((await local('hp:dubs')) as Record<string, { teams: object }>)[SLUG]?.teams ?? {}).length,
    )
    .toBe(1);
  await page.close();
});

test('вузький плеєр (телефон): дзвіночок схований — підписка в меню ⚙', async () => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 400, height: 860 });
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const right = page.locator('hikka-plus-watch .hp-watch__tools:not(.hp-watch__tools--left)');
  await expect(right.getByRole('button', { name: 'Налаштування плеєра' })).toHaveCount(1, { timeout: 20_000 });
  await expect(right.locator('.hp-watch__notifytool')).toBeHidden();
  await right.getByRole('button', { name: 'Налаштування плеєра' }).dispatchEvent('click');
  const inline = right.locator('.hp-watch__notifyinline');
  await expect(inline).toBeVisible();
  await expect(inline.getByRole('menuitemcheckbox', { name: new RegExp(TEAM) })).toBeVisible();
  await page.close();
});
