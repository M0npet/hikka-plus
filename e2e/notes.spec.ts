/*
 * E2E: наші новини одним списком (src/ui/notes-feed.ts, notes-list.tsx, notes-button.tsx) — нові серії (пункт =
 * команда тайтлу) і нові розділи разом, за часом; прочитані не зникають, а тьмяніють. Показують: група «Hikka Plus»
 * у «Сповіщеннях» Hikka (меню на комп'ютері, шторка на телефоні) і наша кнопка перед дзвіночком Hikka.
 * Записи — частково старого виду (до 0.8.8): міграція сховища має зберегти непрочитане. Розмітка меню — як у hikka-next.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const IMG = 'https://cdn.hikka.io/test-poster.jpg';
const IMG2 = 'https://cdn.hikka.io/one-ep.jpg';
const IMG3 = 'https://cdn.hikka.io/novel-poster.jpg';
const LOGO = 'https://images.mikai.me/avatar/small/team-a.webp';
const LOGO2 = 'https://images.mikai.me/avatar/small/team-b.webp';
const SVG = (c: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${c}"/></svg>`;
const ICON = `<svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 19q-.425 0-.712-.288T4 18t.288-.712T5 17h1v-7q0-2.075 1.25-3.687"></path></svg>`;

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let sw: Worker;

/** Шапка з дзвіночком Hikka: клік відкриває меню (data-slot як у Hikka), Escape у меню закриває. */
const page = (kind: 'menu' | 'drawer') => `<!doctype html><html><head><meta charset="utf-8"></head><body>
<header style="display:flex;justify-content:flex-end;gap:4px;padding:8px"><button id="bell">${ICON}</button></header>
<div id="portal"></div>
<script>
  document.getElementById('bell').onclick = () => {
    const p = document.getElementById('portal');
    p.innerHTML = ${JSON.stringify(
      kind === 'menu'
        ? `<div data-slot="dropdown-menu-content" role="menu"><div><span>Сповіщення</span><button>Прочитати всі</button></div>
             <div data-slot="dropdown-menu-separator"></div>
             <div class="overflow-y-auto"><div>Вчора</div><div>Вийшов 10 епізод аніме</div></div></div>`
        : `<div data-slot="drawer-content"><div data-slot="drawer-header"><h2 data-slot="drawer-title">Сповіщення</h2></div>
             <div class="overflow-y-auto"><div>Раніше</div></div></div>`,
    )};
    p.firstElementChild.addEventListener('keydown', (e) => { if (e.key === 'Escape') p.innerHTML = ''; });
  };
</script></body></html>`;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  await context.route('https://hikka.io/notes-*', (r) =>
    r.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: page(new URL(r.request().url()).pathname.slice(7) as 'menu' | 'drawer'),
    }),
  );
  for (const [url, c] of [
    [IMG, 'teal'],
    [IMG2, 'orange'],
    [IMG3, 'green'],
    [LOGO, 'red'],
    [LOGO2, 'blue'],
  ] as const)
    await context.route(url, (r) => r.fulfill({ contentType: 'image/svg+xml', body: SVG(c) }));
  // Записи без постера й лого (стежили до 0.8.4) — дописуємо з Hikka й Mikai, коли пункт показано.
  await context.route('https://api.hikka.io/anime/one-ep', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ slug: 'one-ep', image: IMG2 }) }),
  );
  await context.route('https://api.hikka.io/novel/old-novel', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ slug: 'old-novel', image: IMG3 }) }),
  );
  await context.route('https://api.mikai.me/public/v1/anime/hikka:one-ep/player', (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        result: {
          releases: [
            { kind: 'voice', teams: [{ name: 'Команда Б', avatar: { small: { webp: LOGO2 } } }], episodes: [] },
          ],
        },
      }),
    }),
  );
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const now = Date.now();
  const track = { kind: 'manga', s: 'zenko', sn: 'Zenko', id: '1', t: '', at: now };
  await sw.evaluate(
    ({ img, logo, now, track }) =>
      chrome.storage.local.set({
        // Старий вид (одна команда в тайтлі).
        'hp:dubs': {
          'new-show': {
            name: 'Нове шоу',
            team: 'k',
            tn: 'Команда А',
            n: 5,
            seen: 3,
            at: now,
            nu: now - 3 * 3600_000,
            img,
            logo,
          },
          'one-ep': { name: 'Одна серія', team: 'командаб', tn: 'Команда Б', n: 8, seen: 7, at: now, nu: now - 60_000 },
          'old-show': { name: 'Без новин', team: 'k', tn: 'Команда В', n: 4, seen: 4, at: now, nu: now },
          // Новий вид: прочитана новина в субтитрах.
          'read-show': {
            name: 'Прочитане',
            at: now,
            img,
            teams: { 'xsubs:sub': { tn: 'Саби', n: 3, seen: 3, nf: 3, nu: now - 5 * 3600_000 } },
          },
        },
        'hp:chaps': {
          'manga:new-manga': { ...track, name: 'Нова манґа', n: 12, seen: 11, nu: now - 2 * 3600_000, img },
          'novel:old-novel': {
            ...track,
            kind: 'novel',
            name: 'Старе ранобе',
            t: 'Команда',
            n: 40.5,
            seen: 37,
            nu: now,
          },
          'manga:read-all': { ...track, name: 'Усе прочитано', n: 5, seen: 5, nu: now },
        },
      }),
    { img: IMG, logo: LOGO, now, track },
  );
});

test.afterAll(async () => {
  await context?.close();
});

const group = (p: Page) => p.locator('hikka-plus-notes');
const ORDER = ['Старе ранобе', 'Одна серія', 'Нова манґа', 'Нове шоу', 'Прочитане'];

test('«Сповіщення» Hikka: серії й розділи одним списком; прочитане — тьмяне; вимикач розділів ховає лише їх', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-menu');
  await p.waitForTimeout(500);
  await expect(group(p)).toHaveCount(0); // меню ще не відкрите
  await p.click('#bell');
  // Один хост — першим у прокрутці списку, перед групами Hikka.
  await expect(p.locator('[data-slot="dropdown-menu-content"] .overflow-y-auto > :first-child')).toHaveJSProperty(
    'tagName',
    'HIKKA-PLUS-NOTES',
  );
  const items = group(p).locator('.hp-dnotes__item');
  // Непрочитане за часом, далі прочитане; тайтли без новин — без пунктів.
  await expect(items.locator('.hp-dnotes__title')).toHaveText(ORDER);
  await expect(items.nth(0)).toContainText('Вийшли нові розділи, останній — 40.5 на Zenko · Команда');
  await expect(items.nth(0)).toHaveAttribute('href', '/novel/old-novel');
  await expect(items.nth(1)).toContainText('Вийшла 8 серія в озвучці Команда Б');
  await expect(items.nth(1)).toContainText('1 хв тому');
  await expect(items.nth(2)).toContainText('Вийшов розділ 12 на Zenko');
  await expect(items.nth(3)).toContainText('Вийшли серії 4–5 в озвучці Команда А');
  await expect(items.nth(3).locator('.hp-dnotes__badge img')).toHaveAttribute('src', LOGO);
  await expect(items.nth(4)).toContainText('Вийшла 3 серія в субтитрах Саби');
  await expect(items.nth(4)).toHaveClass(/hp-dnotes__item--read/);
  await expect(items.locator('.hp-dnotes__dot')).toHaveCount(4);
  // Постер і лого, яких бракувало, дописано з Hikka й Mikai.
  await expect(items.nth(0).locator('.hp-dnotes__pic > img')).toHaveAttribute('src', IMG3);
  await expect(items.nth(1).locator('.hp-dnotes__pic > img')).toHaveAttribute('src', IMG2);
  await expect(items.nth(1).locator('.hp-dnotes__badge img')).toHaveAttribute('src', LOGO2);

  await sw.evaluate(() =>
    chrome.storage.local.set({ 'hp:chapPrefs': { on: true, badge: true, notify: false, hikka: false } }),
  );
  await expect(items).toHaveCount(3);
  await sw.evaluate(() =>
    chrome.storage.local.set({ 'hp:chapPrefs': { on: true, badge: true, notify: false, hikka: true } }),
  );
  await expect(items).toHaveCount(5);

  // Клік — перехід, меню Hikka закривається.
  await items.nth(3).click();
  await expect(p.locator('[data-slot="dropdown-menu-content"]')).toHaveCount(0);
  await expect(p).toHaveURL(/\/anime\/new-show$/);
  await p.close();
});

test('«Прочитати всі» Hikka: пункти лишаються — тьмяні й без крапок', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-menu');
  await p.click('#bell');
  const items = group(p).locator('.hp-dnotes__item');
  await expect(items).toHaveCount(5);
  await p.locator('[data-slot="dropdown-menu-content"]').getByRole('button', { name: 'Прочитати всі' }).click();
  await expect(items.locator('.hp-dnotes__dot')).toHaveCount(0);
  await expect(items).toHaveCount(5);
  await expect(group(p).locator('.hp-dnotes__item--read')).toHaveCount(5);
  // Нова новина після прочитаного — знову яскрава, від наступного номера.
  await sw.evaluate(async () => {
    const m = (await chrome.storage.local.get('hp:dubs'))['hp:dubs'];
    const t = m['new-show'].teams.k;
    Object.assign(t, { n: 6, nf: 6, nu: Date.now() });
    await chrome.storage.local.set({ 'hp:dubs': m });
  });
  await expect(items.nth(0)).toContainText('Вийшла 6 серія в озвучці Команда А');
  await expect(items.locator('.hp-dnotes__dot')).toHaveCount(1);
  await p.close();
});

test('наша кнопка перед дзвіночком Hikka: число непрочитаних, меню зі стрічкою, «Прочитати всі», Esc', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-menu');
  const btn = p.locator('hikka-plus-notes-btn');
  await expect(p.locator('hikka-plus-notes-btn + #bell')).toHaveCount(1);
  await expect(btn.locator('.hp-nbtn__count')).toHaveText('1');
  await btn.locator('.hp-nbtn').click();
  const menu = btn.locator('.hp-notes');
  await expect(menu.locator('.hp-dnotes__item')).toHaveCount(5);
  await menu.getByRole('button', { name: 'Прочитати всі' }).click();
  await expect(btn.locator('.hp-nbtn__count')).toHaveCount(0);
  await expect(menu.locator('.hp-dnotes__item')).toHaveCount(5);
  await p.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await p.close();
});

test('шторка на телефоні — та сама група; вимикачі «У сповіщеннях Hikka» ховають її', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-drawer');
  await p.click('#bell');
  await expect(group(p).locator('.hp-dnotes__item')).toHaveCount(5);
  await sw.evaluate(() =>
    chrome.storage.local.set({
      'hp:dubPrefs': { on: true, badge: true, notify: false, hikka: false },
      'hp:chapPrefs': { on: true, badge: true, notify: false, hikka: false },
    }),
  );
  await expect(group(p)).toHaveCount(0);
  await p.close();
});
