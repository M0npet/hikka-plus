/*
 * Телефон і планшет:
 * той самий підмінений hikka.io (e2e/mock.ts), вікно телефону з дотиком. Перевіряє, що панелі поверх плеєра не налазять
 * одна на одну (телефон — вузький плеєр, @container hp-view), «N / M» не обрізано, цілі дотику не дрібніші за 40 px,
 * а меню серій відкривається дотиком.
 */
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, TEAM, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const SIZES = [
  { name: 'телефон', width: 390, height: 844 },
  { name: 'планшет', width: 820, height: 1180 },
];

for (const size of SIZES) {
  test.describe(size.name, () => {
    let context: BrowserContext;
    let page: Page;
    test.beforeAll(async () => {
      context = await chromium.launchPersistentContext('', {
        executablePath: process.env.HP_CHROME || undefined,
        channel: process.env.HP_CHROME ? undefined : 'chromium',
        headless: true,
        viewport: { width: size.width, height: size.height },
        hasTouch: true,
        isMobile: true,
        args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
      });
      await installMock(context);
      if (!context.serviceWorkers().length) await context.waitForEvent('serviceworker');
      page = await context.newPage();
      await page.goto(`https://hikka.io/anime/${SLUG}`);
    });
    test.afterAll(async () => {
      await context?.close();
    });

    test(`${size.name}: панелі поверх плеєра`, async () => {
      const watch = page.locator('hikka-plus-watch');
      const left = watch.locator('.hp-watch__tools--left');
      const right = watch.locator('.hp-watch__tools:not(.hp-watch__tools--left)');
      await expect(left).toHaveClass(/hp-watch__tools--on/, { timeout: 20_000 });
      // Панелі з'являються з анімацією (масштаб вмісту) — міряємо після неї.
      await expect(right).toHaveClass(/hp-watch__tools--on/);
      await expect
        .poll(() =>
          watch
            .locator('.hp-watch__tools > *')
            .evaluateAll((els) => els.every((e) => getComputedStyle(e).transform === 'none')),
        )
        .toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      await left.scrollIntoViewIfNeeded();
      const view = (await watch.locator('.hp-watch__view').boundingBox())!;
      const a = (await left.boundingBox())!;
      const b = (await right.boundingBox())!;
      await page.screenshot({ path: `.output/e2e/touch-${size.width}.png` });
      // Не налазять одна на одну й не виходять за кадр.
      const overlap = a.x + a.width > b.x && b.x + b.width > a.x && a.y + a.height > b.y && b.y + b.height > a.y;
      expect(overlap, `ліва ${JSON.stringify(a)} / права ${JSON.stringify(b)}`).toBe(false);
      for (const r of [a, b]) {
        expect(r.x).toBeGreaterThanOrEqual(view.x - 1);
        expect(r.x + r.width).toBeLessThanOrEqual(view.x + view.width + 1);
      }
      // Цілі дотику ≥ 40 px.
      for (const btn of await watch.locator('.hp-watch__tools .hp-watch__tool').all()) {
        const r = await btn.boundingBox();
        if (r)
          expect(Math.min(r.width, r.height), (await btn.getAttribute('aria-label')) ?? '').toBeGreaterThanOrEqual(
            39.5,
          );
      }
      // «N / M» не обрізано (3302d14 стискав його до 40 px на дотику).
      const ep = watch.locator('.hp-watch__tools--left .hp-watch__tool--ep');
      expect(await ep.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      // Меню серій — дотиком.
      await watch
        .locator('.hp-watch__tools--left .hp-watch__epbtn, .hp-watch__tools--left [aria-haspopup]')
        .first()
        .tap();
      await expect(watch.locator('.hp-watch__eppop')).toBeVisible();
      await page.screenshot({ path: `.output/e2e/touch-${size.width}-menu.png` });
    });

    // На вузькому плеєрі кнопка озвучки — лише аватар, але в меню мають бути назви команд і плеєри, а саме меню —
    // поверх плиток серій під плеєром (раніше плитки з «оком» малювались поверх, а назви ховало правило кнопки).
    test(`${size.name}: меню «Озвучка» — з назвами й поверх плиток серій`, async () => {
      // Вісім команд, як на справжньому тайтлі, — меню довше за плеєр і заходить на плитки серій.
      const releases = Array.from({ length: 8 }, (_, i) => ({
        id: `t_${i + 5}:voice`,
        kind: 'voice',
        teams: [{ id: i + 5, name: i ? `Команда номер ${i + 1}` : TEAM, avatar: null }],
        episodes: [1, 2].map((n) => ({
          number: n,
          sources: [{ provider: 'fenix', embedUrl: `https://fenixplay.xyz/vod/test-${n}` }],
        })),
      }));
      await context.route(`https://api.mikai.me/public/v1/anime/hikka:${SLUG}/player`, (r) =>
        r.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            result: { anime: { ids: { mikai: 1, hikka: SLUG } }, licensed: false, license: null, releases },
          }),
        }),
      );
      await page.reload();
      const watch = page.locator('hikka-plus-watch');
      await expect(watch.locator('.hp-watch__tools--left')).toHaveClass(/hp-watch__tools--on/, { timeout: 20_000 });
      await watch.locator('.hp-watch__view').scrollIntoViewIfNeeded();
      await watch.locator('.hp-watch__tools--left').getByRole('button', { name: 'Озвучка' }).dispatchEvent('click');
      const pop = watch.locator('.hp-watch__tools--left .hp-watch__pop');
      await expect(pop).toBeVisible();
      const names = pop.locator('.hp-watch__opt > .hp-ellipsis');
      expect(await names.count()).toBeGreaterThan(0);
      for (const n of await names.all()) expect((await n.boundingBox())?.width ?? 0).toBeGreaterThan(20);
      await expect(pop.locator('.hp-watch__pl').first()).toBeVisible();
      expect(await pop.locator('.hp-watch__opt').count()).toBe(8);
      // Меню не виходить за ширину плеєра (на телефоні тягнулось за правий край екрана).
      const view = (await watch.locator('.hp-watch__view').boundingBox())!;
      const box = (await pop.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(view.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width + 1);
      // І заходить нижче плеєра — інакше перевірка нижче нічого не перевіряє.
      expect(box.y + box.height).toBeGreaterThan(view.y + view.height);
      await page.screenshot({ path: `.output/e2e/touch-${size.width}-teams.png` });
      // Що лежить у точці кожного пункту меню: сам пункт, а не плитка серії чи щось інше з блоку.
      const covered = await pop.evaluate((el) => {
        const root = el.getRootNode() as ShadowRoot;
        const bad: string[] = [];
        for (const o of el.querySelectorAll('.hp-watch__opt')) {
          const r = o.getBoundingClientRect();
          if (r.bottom > innerHeight) continue;
          const hit = root.elementFromPoint(r.left + 6, r.top + r.height / 2);
          if (hit && !el.contains(hit)) bad.push(`${o.textContent} → ${hit.className}`);
        }
        return bad;
      });
      expect(covered).toEqual([]);
    });
  });
}
