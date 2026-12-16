/*
 * Кнопка й меню на постері (src/cards/poster-ui.ts): на картці «Дивлюсь» з новими серіями — мітка «Нові» без числа,
 * кнопка з'являється лише при наведенні, у меню — точне число; вимикач «Кнопка на картках» ховає кнопку,
 * а на великому постері тайтлу вона лишається, щоб її можна було повернути.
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
  // Без українських постерів — кнопка лише з меню «що нового».
  await sw.evaluate(() =>
    chrome.storage.local.set({
      'hp:cards': { on: true, next: true, read: true, ua: false, pop: true, trk: true, btn: true },
    }),
  );
});

test.afterAll(async () => {
  await context?.close();
});

const cards = () => sw.evaluate(() => chrome.storage.local.get('hp:cards').then((x) => x['hp:cards']));
const opacity = (sel: string) => page.locator(sel).evaluate((b) => getComputedStyle(b).opacity);

test('картка: мітка «Нові», кнопка при наведенні, точне число в меню, вимикач ховає кнопку', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await page.evaluate((slug) => {
    const d = document.createElement('div');
    d.id = 'card';
    d.style.cssText = 'position:fixed;top:10px;left:10px;z-index:99999';
    d.innerHTML =
      `<div data-slot="aspect-ratio" style="position:relative;width:200px;height:280px;overflow:hidden">` +
      `<a href="/anime/${slug}" style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%"></a></div>`;
    document.body.prepend(d);
    // Знімок кешу Hikka: вийшло 6, переглянуто 2, «Дивлюсь».
    document.dispatchEvent(
      new CustomEvent('hikka-plus:cards', { detail: JSON.stringify([[slug, 6, 12, 'ongoing', 2, 'watching']]) }),
    );
  }, SLUG);
  const badges = page.locator('#card hikka-plus-badges');
  await expect(badges).toHaveAttribute('data-n', '4', { timeout: 15_000 });
  // Читачам екрана — повний текст; число «+4» видно лише при наведенні на постер.
  await expect(badges.locator('.sr')).toHaveText('4 нові серії');
  await expect(badges.locator('.num')).toHaveText('+4');

  const btn = page.locator('#card hikka-plus-cover button.ua');
  await expect(btn).toHaveClass(/bare/);
  await page.mouse.move(700, 600);
  await expect.poll(() => opacity('#card hikka-plus-cover button.ua')).toBe('0');
  expect(await badges.locator('.num').evaluate((e) => getComputedStyle(e).opacity)).toBe('0');
  await page.locator('#card [data-slot="aspect-ratio"]').hover();
  await expect.poll(() => opacity('#card hikka-plus-cover button.ua')).toBe('1');
  await expect.poll(() => badges.locator('.num').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');

  const url = page.url();
  await btn.click();
  const menu = page.locator('#card hikka-plus-cover .menu');
  await expect(menu.locator('.new')).toHaveText('4 нові серії');
  await expect(menu.locator('button.pick')).toHaveCount(0); // українських постерів немає
  // Меню відкрите — кнопка видна, навіть коли миша пішла.
  await page.mouse.move(700, 600);
  await expect.poll(() => opacity('#card hikka-plus-cover button.ua')).toBe('1');
  expect(page.url()).toBe(url);

  const opt = menu.locator('button.opt');
  await expect(opt).toHaveAttribute('aria-checked', 'true');
  await opt.click();
  await expect.poll(async () => (await cards())?.btn).toBe(false);
  await expect(page.locator('#card hikka-plus-cover')).toHaveCount(0);
  await expect(badges.locator('.sr')).toHaveText('4 нові серії'); // мітка лишається
});

test('великий постер тайтлу: кнопка лишається — нею повертають кнопку на картках', async () => {
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.id = 'content-cover';
    d.innerHTML =
      '<div data-slot="aspect-ratio" style="position:relative;width:260px;padding-bottom:140%"><div style="position:absolute;inset:0"><img src="https://hikka.io/poster.jpg" style="width:100%;height:100%"></div></div>';
    document.querySelector('#content-left-side')!.prepend(d);
  });
  const big = page.locator('#content-cover hikka-plus-cover button.ua');
  await expect(big).toHaveClass(/big/, { timeout: 15_000 });
  await big.click();
  const opt = page.locator('#content-cover hikka-plus-cover .menu button.opt');
  await expect(opt).toHaveAttribute('aria-checked', 'false');
  await opt.click();
  await expect.poll(async () => (await cards())?.btn).toBe(true);
  // Кнопка на картці повернулась, а на великому постері без українського постера — зникла (показувати нічого).
  await expect(page.locator('#card hikka-plus-cover button.ua')).toHaveCount(1, { timeout: 5_000 });
  await expect(page.locator('#content-cover hikka-plus-cover')).toHaveCount(0);
  await page.close();
});

test('сезон Hikka: сніжинки в налаштуваннях Hikka → морозні змінні; вимикач прибирає', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const edge = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hp-sn-edge').trim());
  // Міст на справжньому сайті шле це з кешу `profileUi` (preferences.effect).
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('hikka-plus:effect', { detail: 'snowfall' })));
  await expect.poll(edge, { timeout: 10_000 }).toContain('oklch(88% 0.06 230)');
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:season').then((x) => x['hp:season'])))
    .toBe('snowfall');
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:seasonOn': false }));
  await expect.poll(edge).toBe('');
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:seasonOn': true }));
  await expect.poll(edge).not.toBe('');
  // Ефект вимкнули на Hikka — сезон за календарем: з грудня по лютий морозне з інеєм, інакше звичайне.
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('hikka-plus:effect', { detail: '' })));
  const winter = [11, 0, 1].includes(new Date().getMonth());
  if (winter) {
    await expect
      .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:season').then((x) => x['hp:season'])))
      .toBe('');
    await expect.poll(edge).toContain('oklch(88% 0.06 230)');
    const frost = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--hp-sn-frost'),
    );
    expect(frost).toContain('data:image/svg+xml');
  } else await expect.poll(edge).toBe('');
  await page.close();
});
