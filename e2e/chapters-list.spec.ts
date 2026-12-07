/*
 * Блок «Розділи» на сторінці манґи: довгий список одразу прокручений до останнього відкритого розділу;
 * «Знайти вручну» одразу шукає на джерелі за назвою з Hikka.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, MANGA_CHAPTERS, hits, installMock, mockState } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const MANY = 60;
const LAST = 50;

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let sw: Worker;

test.beforeAll(async () => {
  mockState.mangaChapters = MANY;
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(
    ([slug, last]) =>
      chrome.storage.local.set({
        [`hp:progress2:manga:${slug}`]: {
          last: { key: String(last), label: `Розділ ${last}`, sourceId: 'uamanga', chapterId: String(99 + last) },
          chapters: { [String(last)]: { pos: 0.3, read: false, at: Date.now() } },
          updatedAt: Date.now(),
        },
      }),
    [MANGA, LAST] as const,
  );
});
test.afterAll(async () => {
  mockState.mangaChapters = MANGA_CHAPTERS;
  await context?.close();
});

const block = () => page.locator('hikka-plus-chapters');

test('довгий список розділів — одразу на останньому відкритому', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const list = block().locator('.hp-list');
  await expect(list.locator('[data-key]')).toHaveCount(MANY, { timeout: 20_000 });
  // Рядок розділу LAST — у видимій частині списку, а список прокручено.
  await expect
    .poll(() =>
      list.evaluate((el, k) => {
        const row = el.querySelector<HTMLElement>(`[data-key="${k}"]`);
        if (!row) return false;
        const l = el.getBoundingClientRect();
        const r = row.getBoundingClientRect();
        return el.scrollTop > 0 && r.top >= l.top && r.bottom <= l.bottom;
      }, String(LAST)),
    )
    .toBe(true);
});

test('оголошення «розділом 999» не рахується розділом', async () => {
  mockState.mangaNotice = true;
  try {
    await page.reload();
    const list = block().locator('.hp-list');
    await expect(list.locator('[data-key]')).toHaveCount(MANY, { timeout: 20_000 });
    await expect(list.locator('[data-key="999"]')).toHaveCount(0);
  } finally {
    mockState.mangaNotice = false;
  }
});

test('«Знайти вручну» — одразу пошук на джерелі за назвою з Hikka', async () => {
  const before = hits.get('GET uamanga.com/api/suggest') ?? 0;
  await block().getByRole('button', { name: 'Знайти вручну' }).click();
  await expect.poll(() => hits.get('GET uamanga.com/api/suggest') ?? 0).toBe(before + 1);
});
