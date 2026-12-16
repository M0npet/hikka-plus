/*
 * Українські постери аніме з каталогу VOC-ALL (поле `p` у hikka_tiny.json, src/cards/covers.ts + src/voc/voc-bg.ts):
 * у Mikai постера немає — показуємо перший з VOC-ALL (картинка з github.io каталогу, шлях закодований), у меню «UA» —
 * кожен постер VOC-ALL з автором, вибір перемикає картинку; «Невідсортовані» й шляхи з `..` відкидаємо.
 * У Mikai постер є — за замовчуванням Mikai, VOC-ALL — пунктами меню нижче.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock, mockState } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const IMAGES = 'https://drbryanman.github.io/VOC-ALL/images/';
const MAIN = 'Постери/Авторські/uaposters/Перший постер.webp';
const TEAM = 'Постери/Від команд/Команда/Другий.webp';
const url = (path: string) => IMAGES + path.split('/').map(encodeURIComponent).join('/');
const svg = (fill: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="14"><rect width="10" height="14" fill="${fill}"/></svg>`;

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let sw: Worker;
/** Чи віддає Mikai український постер цього тайтлу. */
let mikaiHas = false;

test.beforeAll(async () => {
  mockState.voc = {
    v: 1,
    at: '2026-12-04T07:26:00',
    teams: { '1': ['Команда', null] },
    anime: {
      [SLUG]: {
        id: 900,
        p: [
          [MAIN, 'uaposters'],
          [TEAM, 'Команда'],
          ['Постери/Невідсортовані/сирий.webp', 'ні'],
          ['Постери/../../../evil.webp', 'ні'],
          ['https://evil.example/x.webp', 'ні'],
        ],
        r: [{ id: 11, t: [1], s: 'Завершено', e: '2', d: 1 }],
      },
    },
  };
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  // Пізніші маршрути мають перевагу над маршрутами мока.
  await context.route('https://api.mikai.me/public/v1/anime/batch*', (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        result: mikaiHas
          ? {
              [SLUG]: {
                ids: { mikai: 1 },
                images: {
                  uaPoster: {
                    author: 'uaposters',
                    images: {
                      medium: { webp: 'https://cdn.mikai.me/m.webp' },
                      big: { webp: 'https://cdn.mikai.me/b.webp' },
                    },
                  },
                },
              },
            }
          : { [SLUG]: { ids: { mikai: 1 }, images: { uaPoster: null } } },
      }),
    }),
  );
  for (const host of [`${IMAGES}**`, 'https://cdn.mikai.me/**', 'https://hikka.io/poster.jpg'])
    await context.route(host, (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg('#a36') }));
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
});
test.afterAll(async () => {
  mockState.voc = null;
  await context?.close();
});

/**
 * Ліва колонка сторінки тайтлу, як у Hikka (у моку її немає): постер у `#content-cover`, а нижче — «Відстеження» (аватарки
 * з посиланням на профіль) і «Колекції» (мініатюра з посиланням на колекцію) — теж `[data-slot=aspect-ratio]` з картинкою
 * Hikka. Постер має стати лише на `#content-cover`.
 */
async function addLeftSide() {
  await page.evaluate(() => {
    const box = (inner: string, w: number) =>
      `<div data-slot="aspect-ratio" style="position:relative;width:${w}px;padding-bottom:140%">${inner}</div>`;
    const img = '<img src="https://hikka.io/poster.jpg" style="width:100%;height:100%">';
    const d = document.createElement('div');
    d.innerHTML =
      `<div id="content-cover">${box(`<div class="@container" style="position:absolute;inset:0">${img}</div>`, 260)}</div>` +
      `<div class="followings">${box(`<a href="/u/dusttail" style="position:absolute;inset:0">${img}</a>`, 48)}</div>` +
      `<div class="collections">${box(`<a href="/collections/abc" style="position:absolute;inset:0">${img}</a>`, 48)}</div>` +
      `<div class="collections">${box(`<div style="position:absolute;inset:0">${img}</div>`, 48)}</div>`;
    document.querySelector('#content-left-side')!.prepend(d);
  });
}

/** Сторінка тайтлу з постером Hikka в лівій колонці. */
async function openTitle() {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await addLeftSide();
}
const cover = () => page.locator('hikka-plus-cover');
async function menuItems() {
  await cover().locator('button.ua').click();
  const items = cover().locator('.menu button.pick');
  await expect(items.last()).not.toHaveText('Оригінал Hikka');
  return items;
}

test('у Mikai постера немає — перший з VOC-ALL; меню з авторами, вибір перемикає', async () => {
  await openTitle();
  await expect(cover().locator('img')).toHaveAttribute('src', url(MAIN), { timeout: 15_000 });
  // Лише на постері тайтлу — не на аватарках «Відстеження» й мініатюрах «Колекцій» у тій самій колонці.
  await page.waitForTimeout(500);
  await expect(cover()).toHaveCount(1);
  await expect(page.locator('#content-cover hikka-plus-cover')).toHaveCount(1);
  await expect(cover().locator('button.ua')).toHaveAttribute('title', /uaposters, VOC-ALL/);
  const items = await menuItems();
  await expect(items).toHaveText(['Оригінал Hikka', 'VOC-ALL (uaposters)', 'VOC-ALL (Команда)']);
  await expect(items.nth(1)).toHaveAttribute('aria-checked', 'true');
  await items.nth(2).click();
  await expect(cover().locator('img')).toHaveAttribute('src', url(TEAM));
  // Вибір пам'ятається для тайтлу.
  await page.reload();
  await addLeftSide();
  await expect(cover().locator('img')).toHaveAttribute('src', url(TEAM), { timeout: 15_000 });
  await page.close();
});

test('картка: постер під значками Hikka (статус, градієнт) — одразу після картинки в посиланні', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  // Картка як у hikka-next poster-card.tsx: <a> > img, далі значок статусу Hikka (absolute, z-1).
  await page.evaluate((slug) => {
    const d = document.createElement('div');
    d.id = 'card';
    d.style.cssText = 'position:fixed;top:10px;left:10px;z-index:99999';
    d.innerHTML =
      `<div data-slot="aspect-ratio" style="position:relative;width:200px;height:280px;overflow:hidden">` +
      `<a href="/anime/${slug}" style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%">` +
      `<div class="hk-status" style="position:absolute;top:8px;right:8px;z-index:1;width:20px;height:20px;background:#0f0"></div></a></div>`;
    document.body.prepend(d);
  }, SLUG);
  const host = page.locator('#card hikka-plus-cover');
  await expect(host.locator('img')).toHaveAttribute('src', /./, { timeout: 15_000 });
  // Постер — у посиланні після картинки, значок Hikka — після постера (тобто малюється поверх).
  expect(
    await page.evaluate(() => {
      const h = document.querySelector('#card hikka-plus-cover')!;
      const st = document.querySelector('#card .hk-status')!;
      return [
        h.previousElementSibling?.tagName,
        h.parentElement?.tagName,
        !!(h.compareDocumentPosition(st) & Node.DOCUMENT_POSITION_FOLLOWING),
      ];
    }),
  ).toEqual(['IMG', 'A', true]);
  // Видимо саме значок Hikka, а не наш постер: точка значка — зелена. Знімок — після появи постера (0,2 с):
  // під навантаженням повного прогону кадр інколи потрапляв на середину переходу.
  await expect(host.locator('img.on')).toHaveCount(1);
  await page.waitForTimeout(400);
  const box = (await page.locator('#card .hk-status').boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + 5, y: box.y + 5, width: 2, height: 2 } });
  const color = await page.evaluate(async (b64) => {
    const im = new Image();
    im.src = 'data:image/png;base64,' + b64;
    await im.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 2, height: 2 });
    const x = c.getContext('2d')!;
    x.drawImage(im, 0, 0);
    return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, shot.toString('base64'));
  expect(color[1]).toBeGreaterThan(200);
  expect(color[0]).toBeLessThan(60);
  // Клік по кнопці «UA» всередині посилання тайтл не відкриває.
  const url = page.url();
  // Кнопка на картці з'являється лише при наведенні на постер.
  await page.locator('#card [data-slot="aspect-ratio"]').hover();
  await host.locator('button.ua').click();
  await expect(host.locator('.menu')).toBeVisible();
  await host.locator('.menu button.pick').first().click();
  expect(page.url()).toBe(url);
  await page.close();
});

test('у Mikai постер є — за замовчуванням Mikai, VOC-ALL — пунктами нижче', async () => {
  mikaiHas = true;
  await sw.evaluate(() => chrome.storage.local.remove('hp:covers'));
  await openTitle();
  await expect(cover().locator('img')).toHaveAttribute('src', 'https://cdn.mikai.me/b.webp', { timeout: 15_000 });
  const items = await menuItems();
  await expect(items).toHaveText(['Оригінал Hikka', 'Mikai (uaposters)', 'VOC-ALL (uaposters)', 'VOC-ALL (Команда)']);
  await items.nth(2).click();
  await expect(cover().locator('img')).toHaveAttribute('src', url(MAIN));
  await page.close();
});
