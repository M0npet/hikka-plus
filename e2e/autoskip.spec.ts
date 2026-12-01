/*
 * E2E автопропуску (watch-block.tsx): «Пропускати ендинг сам» увімкнено, ендинг з AniSkip → щойно позиція на початку
 * ендингу, у фрейм плеєра йде {seek} на його кінець; повернулися назад у ту саму серію — вдруге не перемотує.
 * Кнопка пропуску (over-buttons.tsx): у ендингу з хвостом > 20 с — «Сцена після титрів», клік шле {seek} на кінець.
 */
import { chromium, expect, test, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock, mockState } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const ED: [number, number] = [1300, 1390];

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

test.beforeAll(async () => {
  mockState.aniskipEd = ED;
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:watchPrefs': { skipEd: true } }));
});

test.afterAll(async () => {
  mockState.aniskipEd = null;
  await context?.close();
});

async function fenixFrame(n: number): Promise<Frame> {
  const find = () => page.frames().find((f) => f.url().startsWith(`https://fenixplay.xyz/vod/test-${n}`));
  await expect.poll(() => !!find(), { timeout: 15_000 }).toBe(true);
  return find()!;
}
const tick = (f: Frame, t: number) =>
  f.evaluate((t) => (window as unknown as { __tick: (t: number) => void }).__tick(t), t);
/** Скільки разів фрейм отримав перемотку на кінець ендингу. */
const seeksToEdEnd = (f: Frame) =>
  f.evaluate(
    (end) => (window as unknown as { __seeks: { seek?: number }[] }).__seeks.filter((m) => m && m.seek === end).length,
    ED[1],
  );

test('автопропуск ендингу: на початку ендингу — {seek} на його кінець, лише раз за серію', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const f = await fenixFrame(1);
  // Мітки AniSkip приходять не одразу — спершу даємо їм дійти.
  await tick(f, 1290);
  await page.waitForTimeout(1500);
  expect(await seeksToEdEnd(f)).toBe(0);
  await tick(f, ED[0] + 1);
  await expect.poll(() => seeksToEdEnd(f), { timeout: 10_000 }).toBe(1);
  // Повернулися до ендингу ще раз (подивитися) — сам уже не перемотує.
  await tick(f, 1290);
  await page.waitForTimeout(800);
  await tick(f, ED[0] + 1);
  await page.waitForTimeout(1500);
  expect(await seeksToEdEnd(f)).toBe(1);
});

test('кнопка пропуску ендингу поверх плеєра: «Сцена після титрів» (після ED > 20 с), клік — {seek} на кінець', async () => {
  // Та сама сторінка: автопропуск у цій серії вже був, тож у ендингу лишається кнопка.
  const f = await fenixFrame(1);
  const skip = page.locator('hikka-plus-watch .hp-watch__over .hp-ob', { hasText: 'Сцена після титрів' });
  await tick(f, ED[0] + 5);
  await expect(skip).toBeVisible({ timeout: 10_000 });
  await skip.click();
  await expect.poll(() => seeksToEdEnd(f), { timeout: 10_000 }).toBe(2);
  // Поза ендингом кнопки немає.
  await tick(f, 600);
  await expect(skip).toHaveCount(0, { timeout: 10_000 });
});
