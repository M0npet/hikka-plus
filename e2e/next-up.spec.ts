/*
 * E2E «Наступна серія» з відліком (src/watch/next-up.ts): ендинг з AniSkip → поріг = початок ендингу → кнопка з
 * відліком; «×» — не перемикати; без «×» через NEXT_COUNTDOWN с відео — перехід на наступну серію сам.
 */
import { chromium, expect, test, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock, mockState } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

test.beforeAll(async () => {
  mockState.aniskipEd = [1300, 1390];
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:watchPrefs': { nextCountdown: true } }));
});

test.afterAll(async () => {
  mockState.aniskipEd = null;
  await context?.close();
});

const watch = () => page.locator('hikka-plus-watch');
const nextBtn = () => watch().locator('.hp-ob', { hasText: 'Наступна серія' });

async function fenixFrame(n: number): Promise<Frame> {
  const find = () => page.frames().find((f) => f.url().startsWith(`https://fenixplay.xyz/vod/test-${n}`));
  await expect.poll(() => !!find(), { timeout: 15_000 }).toBe(true);
  return find()!;
}
const tick = (f: Frame, t: number) =>
  f.evaluate((t) => (window as unknown as { __tick: (t: number) => void }).__tick(t), t);

test('відлік на ендингу: без «×» — перехід на наступну серію', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const f = await fenixFrame(1);
  // Мітки AniSkip приходять не одразу — до них поріг приблизний (остання хвилина), тож спершу даємо їм дійти.
  await tick(f, 1290);
  await page.waitForTimeout(1500);
  await tick(f, 1301);
  await expect(nextBtn().locator('.hp-ob__count')).toBeVisible({ timeout: 10_000 });
  // 5 с відео (мок «грає» 1 с за 1 с) — і плеєр сам переходить на 2-у серію.
  await fenixFrame(2);
});

test('відлік на ендингу: «×» — не перемикати', async () => {
  await watch().locator('.hp-watch__tools--left').getByRole('button', { name: 'Попередня серія' }).click();
  const f = await fenixFrame(1);
  await tick(f, 1301);
  await expect(nextBtn().locator('.hp-ob__count')).toBeVisible({ timeout: 10_000 });
  await watch().getByRole('button', { name: 'Не перемикати' }).click();
  await expect(nextBtn()).toHaveCount(0);
  // Відео йде далі (понад відлік) — лишаємося на 1-й серії.
  await page.waitForTimeout(7000);
  await expect(nextBtn()).toHaveCount(0);
  expect(page.frames().some((x) => x.url().startsWith('https://fenixplay.xyz/vod/test-2'))).toBe(false);
});
