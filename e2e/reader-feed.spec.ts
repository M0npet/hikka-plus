/*
 * E2E безкінечної стрічки манґи (манґа «вертикально», стрічка за замовчуванням увімкнена):
 * докрутили до кінця розділу 1 — підвантажився розділ 2, адреса перейшла на нього, розділ 1 — прочитаний;
 * місце в розділі зберігається — «Продовжити» відкриває ту саму сторінку стрічки.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, MANGA_PAGES, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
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
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:settings': { manga: { modeManga: 'vertical' } } }));
});
test.afterAll(async () => {
  await context?.close();
});

const reader = () => page.locator('hikka-plus-reader');
const scroll = () => reader().locator('.hp-reader__scroll');
const pct = () => reader().locator('.hp-bar__pct');
const hash = () => new URL(page.url()).hash;
/** Збережений прогрес розділу (ключ — номер розділу). */
const saved = (key: string) =>
  sw.evaluate(
    async ([slug, k]) => {
      const v = await chrome.storage.local.get(`hp:progress2:manga:${slug}`);
      const p = v[`hp:progress2:manga:${slug}`] as { chapters: Record<string, { read: boolean; page?: number }> };
      return p?.chapters?.[k] ?? null;
    },
    [MANGA, key] as const,
  );
/** Прокрутити стрічку так, щоб верх сторінки `pg` розділу `seg` був на `at` частці висоти екрана. */
const scrollToPage = (seg: string, pg: number, at = 0) =>
  scroll().evaluate(
    (el, [s, p, a]) => {
      const t = el.querySelector<HTMLElement>(`[data-seg="${s}"] [data-page="${p}"]`);
      if (!t) return false;
      el.scrollTop += t.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight * a;
      return true;
    },
    [seg, pg, at] as const,
  );

test('стрічка: кінець розділу 1 — підвантажився розділ 2, адреса на ньому, розділ 1 прочитаний', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const btn = page.locator('hikka-plus-read-button .hp-read');
  await expect(btn).toBeEnabled({ timeout: 20_000 });
  await btn.click();
  await expect(scroll()).toHaveClass(/hp-reader__scroll--touch/, { timeout: 15_000 });
  await expect(reader().locator('[data-seg="100"] [data-page]')).toHaveCount(MANGA_PAGES, { timeout: 15_000 });
  expect(hash()).toBe('#read=uamanga%3A100');
  // Біля кінця розділу 1 — наступний підвантажується в ту саму стрічку.
  await expect.poll(() => scrollToPage('100', MANGA_PAGES - 1)).toBe(true);
  await expect(reader().locator('[data-seg="101"] [data-page]')).toHaveCount(MANGA_PAGES, { timeout: 10_000 });
  // Розділ 2 посередині екрана — адреса й прогрес за ним, попередній відмічено прочитаним.
  await expect.poll(() => scrollToPage('101', 0, 0.3)).toBe(true);
  await expect.poll(hash).toBe('#read=uamanga%3A101');
  await expect.poll(async () => (await saved('1'))?.read).toBe(true);
  await expect(pct()).toContainText(`стор. 1/${MANGA_PAGES}`);
  // Перехід прокруткою не перезавантажує розділ: розділ 1 лишився у стрічці.
  await expect(reader().locator('[data-seg="100"]')).toHaveCount(1);
});

test('стрічка: місце збереглося — «Продовжити» відкриває ту саму сторінку', async () => {
  await expect.poll(() => scrollToPage('101', 1, 0.1)).toBe(true);
  await expect(pct()).toContainText(`стор. 2/${MANGA_PAGES}`);
  await expect.poll(async () => (await saved('2'))?.page).toBe(1);
  await page.keyboard.press('Escape');
  await expect(reader()).toHaveCount(0);
  const btn = page.locator('hikka-plus-read-button .hp-read');
  await expect(btn).toContainText('Продовжити');
  await btn.click();
  await expect.poll(hash).toBe('#read=uamanga%3A101');
  await expect(pct()).toContainText(`стор. 2/${MANGA_PAGES}`, { timeout: 10_000 });
  const pageTop = () =>
    scroll().evaluate((el) => {
      const t = el.querySelector<HTMLElement>('[data-page="1"]');
      return t ? t.getBoundingClientRect().top - el.getBoundingClientRect().top : null;
    });
  // Сторінка 2 — біля верху екрана (відновлення за номером сторінки, не з початку розділу).
  await expect.poll(async () => Math.abs((await pageTop()) ?? 1e9)).toBeLessThan(30);
});
