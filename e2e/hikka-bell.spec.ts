/*
 * E2E: число на дзвіночку Hikka = її непрочитані + наші пункти в «Сповіщеннях» (src/ui/hikka-bell.ts).
 * Розмітка дзвіночка — як у hikka-next: на комп'ютері значок у кнопці (`-right-1 -bottom-1`), на телефоні — у
 * `span.relative` вкладки «Сповіщення» (`-top-1 -right-2`). Число Hikka — з її кешу через міст; тут сторінка шле
 * ту саму подію сама.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const ICON = `<svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M5 19q-.425 0-.712-.288T4 18t.288-.712T5 17h1v-7q0-2.075 1.25-3.687T10.5 4.2v-.7q0-.625.438-1.062T12 2t1.063.438T13.5 3.5v.7q2 .5 3.25 2.113T18 10v7h1q.425 0 .713.288T20 18t-.288.713T19 19zm7 3q-.825 0-1.412-.587T10 20h4q0 .825-.587 1.413T12 22"></path></svg>`;
const BADGE = `<span class="hk" style="position:absolute;right:-4px;bottom:-4px">3</span>`;
const PAGES = {
  desk: `<button id="bell" style="position:relative;margin:40px;width:36px;height:36px">${ICON}${BADGE}</button>`,
  tab: `<button id="tab"><span style="display:flex;flex-direction:column"><span id="box" style="position:relative">${ICON}</span><span>Сповіщення</span></span></button>`,
};

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let sw: Worker;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  await context.route('https://hikka.io/bell-*', (r) =>
    r.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><head><meta charset="utf-8"></head><body>${PAGES[new URL(r.request().url()).pathname.slice(6) as keyof typeof PAGES]}</body></html>`,
    }),
  );
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const now = Date.now();
  const track = { kind: 'manga', s: 'zenko', sn: 'Zenko', id: '1', t: '', at: now };
  const dub = { team: 'k', tn: 'Команда', at: now, nu: now };
  await sw.evaluate(
    ({ track, dub }) =>
      chrome.storage.local.set({
        'hp:dubs': {
          a: { ...dub, name: 'А', n: 5, seen: 3 }, // 2 серії — один пункт
          b: { ...dub, name: 'Б', n: 2, seen: 1 },
          c: { ...dub, name: 'В', n: 4, seen: 4 }, // усе бачено
        },
        'hp:chaps': { 'manga:m': { ...track, name: 'М', n: 12, seen: 11 } },
      }),
    { track, dub },
  );
});

test.afterAll(async () => {
  await context?.close();
});

const label = (p: Page) => p.locator('hikka-plus-bell span');

test('комп’ютер: значок Hikka 3 + 3 наші пункти = 6, поверх її значка; число з кешу Hikka — замість тексту', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/bell-desk');
  await expect(label(p)).toHaveText('6');
  await expect(p.locator('#bell > hikka-plus-bell')).toHaveCount(1);
  // На місці значка Hikka і того самого розміру або більший.
  const [ours, theirs] = await Promise.all([label(p).boundingBox(), p.locator('.hk').boundingBox()]);
  expect(Math.abs(ours!.x + ours!.width - (theirs!.x + theirs!.width))).toBeLessThan(2);
  expect(Math.abs(ours!.y + ours!.height - (theirs!.y + theirs!.height))).toBeLessThan(2);
  expect(ours!.height).toBe(16);

  await p.evaluate(() => document.dispatchEvent(new CustomEvent('hikka-plus:note-count', { detail: '98' })));
  await expect(label(p)).toHaveText('99+');
  await p.evaluate(() => document.dispatchEvent(new CustomEvent('hikka-plus:note-count', { detail: '0' })));
  await expect(label(p)).toHaveText('3');
  await p.close();
});

test('телефон: значка Hikka немає — лише наші; вимикачі «У сповіщеннях Hikka» прибирають наше число', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/bell-tab');
  await expect(label(p)).toHaveText('3');
  await expect(p.locator('#box > hikka-plus-bell')).toHaveAttribute('data-tab', '');

  await sw.evaluate(() =>
    chrome.storage.local.set({ 'hp:dubPrefs': { on: true, badge: true, notify: false, every: 30, hikka: false } }),
  );
  await expect(label(p)).toHaveText('1');
  await sw.evaluate(() =>
    chrome.storage.local.set({ 'hp:chapPrefs': { on: true, badge: true, notify: false, every: 60, hikka: false } }),
  );
  await expect(p.locator('hikka-plus-bell')).toHaveCount(0);
  await p.close();
});
