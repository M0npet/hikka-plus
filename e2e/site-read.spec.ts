/*
 * E2E «+1» віджета Hikka для манґи (MK 2026-12-01 01:51: «может его сделать по аналогии с аниме?»): розділ прочитано →
 * натискаємо «Додати розділ» у віджеті «у списку» Hikka, лише коли він показує рівно n − 1; стрибок — не натискаємо.
 * Розмітка віджета — як у hikka-next (число в `p span span`, кнопки з aria-label «Прибрати/Додати розділ»).
 */
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const ZENKO_ID = '779';
const SEP = '@#%&;№%#&**#!@';

let context: BrowserContext;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  await context.route(/api\.zenko\.online\//, (route) => {
    const u = new URL(route.request().url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(body),
      });
    if (u.pathname === `/titles/${ZENKO_ID}/chapters`)
      return json(
        ['1', '2', '3', '4'].map((n, i) => ({
          id: 700 + i,
          name: `1${SEP}${n}${SEP}`,
          titleId: Number(ZENKO_ID),
          isPublished: true,
        })),
      );
    return json({ error: 'not found' }, 404);
  });
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(
    ([slug, zid]) =>
      chrome.storage.local.set({
        [`hp:bind2:manga:${slug}`]: {
          active: null,
          links: {
            zenko: { remoteId: zid, title: 'Тестова манґа', url: `https://zenko.online/titles/${zid}`, manual: true },
          },
          teams: {},
          misses: {},
        },
      }),
    [MANGA, ZENKO_ID],
  );
});

test.afterAll(async () => {
  await context?.close();
});

/** Віджет Hikka з n розділів + звіт мосту (у списку). Клік «Додати розділ» рахуємо в __plus і збільшуємо число. */
const widget = (page: Page, n: number) =>
  page.evaluate(
    ({ slug, n }) => {
      const w = window as unknown as { __plus: number };
      w.__plus = 0;
      document.querySelector('#hp-widget')?.remove();
      const d = document.createElement('div');
      d.id = 'hp-widget';
      d.innerHTML = `<div><div><p><svg></svg><span><span>${n}</span>/4 розділів</span></p></div><div><button aria-label="Прибрати розділ">−</button><button aria-label="Додати розділ" id="plus">+</button></div></div>`;
      document.querySelector('#content-left-side')!.prepend(d);
      document.querySelector('#plus')!.addEventListener('click', () => {
        w.__plus++;
        const s = d.querySelector('span span')!;
        s.textContent = String(Number(s.textContent) + 1);
      });
      document.dispatchEvent(new CustomEvent('hikka-plus:read-count', { detail: `manga\n${slug}\n${n}\n1` }));
    },
    { slug: MANGA, n },
  );
const plus = (page: Page) => page.evaluate(() => (window as unknown as { __plus: number }).__plus);
const mark = (page: Page, n: string) =>
  page
    .locator('hikka-plus-chapters [role=listitem]')
    .filter({ hasText: `Розділ ${n}` })
    .locator('button[title="Позначити прочитаним"]')
    .click();

test('прочитав наступний розділ — «+1» у віджеті Hikka, без нашого входу; стрибок — ні', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const rows = page.locator('hikka-plus-chapters [role=listitem]');
  await expect(rows).toHaveCount(4, { timeout: 20_000 });
  await widget(page, 1);
  await expect(page.locator('hikka-plus-chapters')).toContainText('Прочитано 1 з 4', { timeout: 10_000 });
  await page.waitForTimeout(300);
  expect(await plus(page)).toBe(0);
  // Розділ 2 (Hikka показує 1) — натискаємо рівно раз.
  await mark(page, '2');
  await expect.poll(() => plus(page), { timeout: 5_000 }).toBe(1);
  await page.waitForTimeout(500);
  expect(await plus(page)).toBe(1);
  // Розділ 4 через голову 3-го: Hikka показує 2, а прочитано до 4 — не натискаємо (це піде нашим входом, якщо він є).
  await widget(page, 2);
  await mark(page, '4');
  await page.waitForTimeout(1000);
  expect(await plus(page)).toBe(0);
  await page.close();
});
