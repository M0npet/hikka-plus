/*
 * Панелі поверх плеєра (player-tools.tsx): праворуч — «Ширше», розмір плеєра, «Вимкнути світло»;
 * ліворуч у списку «Плеєр» — «Улюблений плеєр». Перевіряємо стан кнопок, розкладку блоку і що вибір запам'ятовано.
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock } from './mock';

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

const prefs = () =>
  sw.evaluate(
    async () => ((await chrome.storage.local.get('hp:watchPrefs'))['hp:watchPrefs'] ?? {}) as Record<string, unknown>,
  );

test('праворуч: «Ширше», розмір плеєра, «Вимкнути світло»; ліворуч: улюблений плеєр', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await expect
    .poll(() => page.frames().some((f) => f.url().startsWith('https://fenixplay.xyz/vod/test-1')), { timeout: 20_000 })
    .toBe(true);
  const watch = page.locator('hikka-plus-watch');
  const stage = watch.locator('section.hp-watch__stage');
  const right = watch.locator('.hp-watch__tools:not(.hp-watch__tools--left)');
  // Панель може бути прихована (немає руху миші) — тиснемо подією, як клавіатура.
  const press = (name: string | RegExp) => right.getByRole('button', { name }).dispatchEvent('click');

  // «Ширше» → увесь блок на ширину сітки, кнопка натиснута, запам'ятовано.
  await expect(stage).not.toHaveClass(/hp-watch__stage--wide/);
  await press('Ширше');
  await expect(stage).toHaveClass(/hp-watch__stage--wide/);
  await expect(right.getByRole('button', { name: 'Звичайний розмір' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await prefs()).wide).toBe(true);

  // Розмір плеєра по колу: сітка → вікно (кнопка з'являється лише в «Ширше»).
  await press(/^Розмір плеєра/);
  await expect(stage).toHaveClass(/hp-watch__stage--window/);
  await expect.poll(async () => (await prefs()).size).toBe('window');

  // «Вимкнути світло» → затемнення навколо плеєра; удруге — світло назад.
  await press('Вимкнути світло');
  await expect(right.getByRole('button', { name: 'Увімкнути світло' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('hikka-plus-dim')).toHaveCount(1);
  await press('Увімкнути світло');
  await expect(page.locator('hikka-plus-dim')).toHaveCount(0);

  // «Звичайний розмір» — назад у колонку.
  await press('Звичайний розмір');
  await expect(stage).not.toHaveClass(/hp-watch__stage--wide/);

  // Ліворуч: список «Плеєр» → серце «Улюблений плеєр».
  await watch.locator('.hp-watch__tools--left').getByRole('button', { name: 'Плеєр' }).dispatchEvent('click');
  const fav = watch.getByRole('button', { name: 'Улюблений плеєр' });
  await expect(fav).toHaveAttribute('aria-pressed', 'false');
  await fav.dispatchEvent('click');
  await expect(fav).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await prefs()).favPlayer).toBe('fenix');
});

test('«Ширше» на вузькому екрані (ліва колонка Hikka схована) — блок повертається у звичайний, вибір не губиться', async () => {
  await sw.evaluate(async () => {
    const cur = (await chrome.storage.local.get('hp:watchPrefs'))['hp:watchPrefs'] ?? {};
    await chrome.storage.local.set({ 'hp:watchPrefs': { ...cur, wide: true, size: 'grid' } });
  });
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const watch = page.locator('hikka-plus-watch');
  const stage = watch.locator('section.hp-watch__stage');
  await expect(stage).toHaveClass(/hp-watch__stage--wide/);
  await expect(watch).toHaveCSS('position', 'absolute');

  // Так Hikka складає сторінку на вузькому екрані: бічну колонку ховає.
  await page.addStyleTag({ content: '#content-left-side { display: none }' });
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(stage).not.toHaveClass(/hp-watch__stage--wide/);
  await expect(watch).not.toHaveCSS('position', 'absolute');
  await expect(page.locator('hikka-plus-gap')).toHaveCount(0);
  // Налаштування лишається — на широкому екрані «Ширше» ввімкнеться знову.
  expect((await prefs()).wide).toBe(true);
  await page.close();
});
