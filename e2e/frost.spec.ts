/*
 * Іній узимку (src/core/frost.ts, src/core/season.ts, src/cards/cards.ts): на кожному постері картки свій
 * <hikka-plus-frost> (варіант із ключа тайтлу), на замалих постерах — ні; паморозь по краях вікна; вимикачі
 * «Іній» / «на постерах» / «по краях вікна» / «Анімації холоду» прибирають своє одразу, без перезавантаження.
 * Сезон задаємо явно (`hp:season`), щоб тест не залежав від місяця.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock } from './mock';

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
  await sw.evaluate(() =>
    chrome.storage.local.set({
      'hp:season': 'snowfall',
      'hp:cards': { on: true, next: true, read: true, ua: false, pop: true, trk: true, btn: true },
    }),
  );
});

test.afterAll(async () => {
  await context?.close();
});

const setFrost = (v: object) => sw.evaluate((x) => chrome.storage.local.set({ 'hp:frost': x }), v);
const rootVar = (name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test('постери: свій іній на кожному, на замалих — ні; вимикачі прибирають іній, паморозь і анімації', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await page.evaluate(() => {
    const card = (slug: string, w: number) =>
      `<div data-slot="aspect-ratio" style="position:relative;width:${w}px;height:${Math.round(w * 1.4)}px">` +
      `<a href="/anime/${slug}" style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%"></a></div>`;
    const d = document.createElement('div');
    d.id = 'cards';
    d.style.cssText = 'position:fixed;top:10px;left:10px;z-index:99999;display:flex;gap:8px';
    d.innerHTML = ['a-1', 'b-22', 'c-333', 'd-4444', 'e-55555', 'f-666666'].map((s) => card(s, 160)).join('');
    d.insertAdjacentHTML('beforeend', `<div id="tiny">${card('tiny-1', 44)}</div>`);
    // Ще не розкладена картка (карусель, прихована вкладка): ширина 0, потім з'являється.
    d.insertAdjacentHTML('beforeend', `<div id="late" style="display:none">${card('late-7', 160)}</div>`);
    document.body.prepend(d);
  });
  const frost = page.locator('#cards hikka-plus-frost');
  await expect(frost).toHaveCount(6, { timeout: 15_000 });
  // Одразу після картинки Hikka (значки Hikka далі в розмітці лишаються поверх).
  await expect(page.locator('#cards img + hikka-plus-frost')).toHaveCount(6);
  await expect(page.locator('#tiny hikka-plus-frost')).toHaveCount(0);
  const looks = await frost.evaluateAll((els) =>
    els.map((e) => `${e.getAttribute('data-v')}/${e.getAttribute('data-m')}`),
  );
  expect(new Set(looks).size).toBeGreaterThan(3);
  // Іній лежить на своєму постері — і дзеркальний теж (раніше дзеркало від кута виносило його за край).
  await page.waitForTimeout(1_500);
  const off = await frost.evaluateAll((els) =>
    els
      .map((e) => {
        const f = e.getBoundingClientRect();
        const b = e.closest('[data-slot="aspect-ratio"]')!.getBoundingClientRect();
        return Math.abs(f.left - b.left) + Math.abs(f.right - b.right) + Math.abs(f.top - b.top);
      })
      .filter((d) => d > 1),
  );
  expect(off).toEqual([]);
  expect(looks.some((l) => l.endsWith('/1'))).toBe(true);
  // Правило hikka.io: жодної вічної анімації без наведення (кожна — робота на кожному кадрі сторінки годинами).
  // Обходимо все, і наші Shadow DOM, і ::before/::after; мітки «Нові» теж є.
  await page.evaluate(() =>
    document.dispatchEvent(
      new CustomEvent('hikka-plus:cards', { detail: JSON.stringify([['a-1', 8, 12, 'ongoing', 5, 'watching']]) }),
    ),
  );
  await expect(page.locator('#cards hikka-plus-badges')).toHaveCount(1);
  await page.mouse.move(5, 700);
  const endless = () =>
    page.evaluate(() => {
      const out: string[] = [];
      const walk = (root: Document | ShadowRoot) => {
        for (const el of root.querySelectorAll('*')) {
          for (const pseudo of [null, '::before', '::after']) {
            const cs = getComputedStyle(el, pseudo);
            if (cs.animationName !== 'none' && cs.animationIterationCount.includes('infinite'))
              out.push(`${el.tagName.toLowerCase()}.${el.className}${pseudo ?? ''}`);
          }
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
      return out;
    });
  expect(await endless()).toEqual([]);
  // Наведення на постер із міткою: хвиля й пульс — поки миша там.
  await page.locator('#cards [data-slot="aspect-ratio"]').first().hover();
  expect(
    await page
      .locator('#cards hikka-plus-badges')
      .evaluate((h) => getComputedStyle(h.shadowRoot!.querySelector('.wave')!).animationIterationCount),
  ).toBe('infinite');
  await page.mouse.move(5, 700);
  // Під мишею іскри мерехтять, поки мишу не прибрали.
  await page.locator('#cards [data-slot="aspect-ratio"]').first().hover();
  expect(await frost.first().evaluate((e) => getComputedStyle(e, '::after').animationIterationCount)).toBe('infinite');
  await page.mouse.move(5, 700);
  await page.evaluate(() => (document.getElementById('late')!.style.display = 'block'));
  await expect(page.locator('#late hikka-plus-frost')).toHaveCount(1, { timeout: 5_000 });
  await page.evaluate(() => document.getElementById('late')!.remove());
  // Малюнок справді є (стилі з нашого <style> у head) — готовий растр із пакета, і сторінка Hikka може його взяти
  // (web_accessible_resources): інакше іній мовчки зник би.
  const bg = await frost.first().evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(bg).toMatch(/\/tex\/poster-\d\.webp/);
  const loads = (css: string) =>
    page.evaluate(async (c) => {
      const img = new Image();
      img.src = /url\("?([^")]+)"?\)/.exec(c)![1]!;
      await img.decode();
      return img.naturalWidth;
    }, css);
  expect(await loads(bg)).toBe(300);
  expect(await loads(await rootVar('--hp-sn-frost'))).toBe(480);
  const rime = await page.locator('hikka-plus-rime').evaluate((e) => getComputedStyle(e).backgroundImage);
  expect(rime).toContain('/tex/rime-tl.webp');
  await expect(page.locator('body > hikka-plus-rime')).toHaveCount(1);
  expect(await rootVar('--hp-sn-play')).toBe('running');

  await setFrost({ on: true, posters: false, edges: true, anim: true });
  await expect(frost).toHaveCount(0);
  await setFrost({ on: true, posters: true, edges: false, anim: true });
  await expect(frost).toHaveCount(6);
  await expect(page.locator('hikka-plus-rime')).toHaveCount(0);
  // Без «Живого інею» мерехтіння скінченне; з ним — безперервне.
  expect(await rootVar('--hp-sn-iter')).toBe('');
  await setFrost({ on: true, posters: true, edges: true, anim: true, live: true });
  await expect.poll(() => rootVar('--hp-sn-iter')).toBe('infinite');
  expect(
    await page.locator('hikka-plus-rime').evaluate((e) => getComputedStyle(e, '::before').animationIterationCount),
  ).toBe('infinite');
  // На постерах без наведення — ні: сотні карток.
  expect(await frost.first().evaluate((e) => getComputedStyle(e, '::after').animationIterationCount)).toBe('1');
  await setFrost({ on: true, posters: true, edges: true, anim: false });
  await expect.poll(() => rootVar('--hp-sn-play')).toBe('');
  expect(await rootVar('--hp-sn-iter')).toBe('');
  expect(await rootVar('--hp-sn-frost')).toContain('/tex/glass.webp');
  await setFrost({ on: false, posters: true, edges: true, anim: true });
  await expect(frost).toHaveCount(0);
  await expect(page.locator('hikka-plus-rime')).toHaveCount(0);
  await expect.poll(() => rootVar('--hp-sn-frost')).toBe('');
  // Сезонне скло без інею лишається.
  expect(await rootVar('--hp-sn-edge')).not.toBe('');
  await setFrost({ on: true, posters: true, edges: true, anim: true });
  await expect(frost).toHaveCount(6);
  await page.close();
});

test('налаштування: «Іній» ховає й показує свої пункти, вимикачі пишуть у сховище', async () => {
  const id = new URL(sw.url()).host;
  page = await context.newPage();
  await page.goto(`chrome-extension://${id}/options.html#hikka`);
  const row = (k: string) => page.locator(`[data-k="${k}"]`);
  await expect(row('Іній')).toBeVisible({ timeout: 10_000 });
  await expect(row('Іній на постерах')).toBeVisible();
  await row('Іній на постерах').getByRole('switch').click();
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:frost').then((x) => x['hp:frost']?.posters)))
    .toBe(false);
  await expect(row('Живий іній')).toBeVisible();
  await row('Живий іній').getByRole('switch').click();
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:frost').then((x) => x['hp:frost']?.live)))
    .toBe(true);
  await row('Іній').getByRole('switch').click();
  await expect(row('Анімації холоду')).toHaveCount(0);
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:frost').then((x) => x['hp:frost']?.on)))
    .toBe(false);
  await page.close();
});
