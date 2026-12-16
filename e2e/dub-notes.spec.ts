/*
 * E2E: нові серії в озвучках — пунктами у списку «Сповіщення» Hikka (src/watch/dub-notes.tsx).
 * Розмітка списку — як у hikka-next (меню Base UI: шапка «Сповіщення», роздільник, прокрутка; на телефоні —
 * шторка з прихованим заголовком). Сторінка — своя, маршрутом поверх моку.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const IMG = 'https://cdn.hikka.io/test-poster.jpg';
const IMG2 = 'https://cdn.hikka.io/one-ep.jpg';
const LOGO = 'https://images.mikai.me/avatar/small/team-a.webp';
const LOGO2 = 'https://images.mikai.me/avatar/small/team-b.webp';
const SVG = (c: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${c}"/></svg>`;

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let sw: Worker;

/** Сторінка з дзвіночком: клік відкриває меню (data-slot як у Hikka), Escape у меню закриває. */
const page = (kind: 'menu' | 'drawer' | 'other') => `<!doctype html><html><head><meta charset="utf-8"></head><body>
<button id="bell">bell</button><div id="portal"></div>
<script>
  const open = () => {
    const p = document.getElementById('portal');
    p.innerHTML = ${JSON.stringify(
      kind === 'menu'
        ? `<div data-slot="dropdown-menu-content" role="menu"><div><span>Сповіщення</span><button>Прочитати всі</button></div>
             <div data-slot="dropdown-menu-separator"></div>
             <div class="overflow-y-auto"><div>Вчора</div><div>Вийшов 10 епізод аніме</div></div></div>`
        : kind === 'drawer'
          ? `<div data-slot="drawer-content"><div data-slot="drawer-header"><h2 data-slot="drawer-title">Сповіщення</h2></div>
             <div class="overflow-y-auto"><div>Раніше</div></div></div>`
          : `<div data-slot="dropdown-menu-content" role="menu"><div>Профіль</div>
             <div data-slot="dropdown-menu-separator"></div><div><div>Налаштування</div></div></div>`,
    )};
    const m = p.firstElementChild;
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') p.innerHTML = ''; });
  };
  document.getElementById('bell').onclick = open;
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
      body: page(new URL(r.request().url()).pathname.slice(7) as 'menu' | 'drawer' | 'other'),
    }),
  );
  for (const [url, c] of [
    [IMG, 'teal'],
    [IMG2, 'orange'],
    [LOGO, 'red'],
    [LOGO2, 'blue'],
  ] as const)
    await context.route(url, (r) => r.fulfill({ contentType: 'image/svg+xml', body: SVG(c) }));
  // Запис без постера й лого (стежили до 0.8.4) — дописуємо з Hikka й Mikai, коли пункт показано.
  await context.route('https://api.hikka.io/anime/one-ep', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ slug: 'one-ep', image: IMG2 }) }),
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
  await sw.evaluate(
    ({ img, logo, now }) =>
      chrome.storage.local.set({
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
          'old-show': { name: 'Без нових', team: 'k', tn: 'Команда В', n: 4, seen: 4, at: now, nu: now },
        },
      }),
    { img: IMG, logo: LOGO, now },
  );
});

test.afterAll(async () => {
  await context?.close();
});

const host = (p: Page) => p.locator('hikka-plus-dub-notes');

test('меню «Сповіщення»: нові серії першими, у стилі Hikka; інші меню й старі тайтли — без пунктів', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-menu');
  await p.waitForTimeout(800);
  await expect(host(p)).toHaveCount(0); // меню ще не відкрите
  await p.click('#bell');
  // Хост — першим у прокрутці списку, перед групою «Вчора» Hikka.
  await expect(p.locator('[data-slot="dropdown-menu-content"] .overflow-y-auto > :first-child')).toHaveJSProperty(
    'tagName',
    'HIKKA-PLUS-DUB-NOTES',
  );
  const items = host(p).locator('.hp-dnotes__item');
  await expect(items).toHaveCount(2);
  // Найсвіжіша новина — першою.
  await expect(items.nth(0)).toContainText('Одна серія');
  await expect(items.nth(0)).toContainText('Вийшла 8 серія в озвучці Команда Б');
  await expect(items.nth(0)).toContainText('1 хв тому');
  await expect(items.nth(1)).toContainText('Вийшли серії 4–5 в озвучці Команда А');
  await expect(items.nth(1)).toContainText('3 год тому');
  await expect(items.nth(1).locator('.hp-dnotes__pic > img')).toHaveAttribute('src', IMG);
  await expect(items.nth(1).locator('.hp-dnotes__badge img')).toHaveAttribute('src', LOGO);
  // Старий запис: постер з Hikka й лого команди з Mikai дописано й показано.
  await expect(items.nth(0).locator('.hp-dnotes__pic > img')).toHaveAttribute('src', IMG2);
  await expect(items.nth(0).locator('.hp-dnotes__badge img')).toHaveAttribute('src', LOGO2);
  expect(
    await sw.evaluate(async () => {
      const t = (await chrome.storage.local.get('hp:dubs'))['hp:dubs']['one-ep'];
      return [t.img, t.logo, t.seen, t.n];
    }),
  ).toEqual([IMG2, LOGO2, 7, 8]);
  await expect(items.nth(1)).toHaveAttribute('href', '/anime/new-show');
  await expect(host(p)).not.toContainText('Без нових');

  // Клік — перехід і меню закривається, як після пункту Hikka.
  await items.nth(1).click();
  await expect(p.locator('[data-slot="dropdown-menu-content"]')).toHaveCount(0);
  await expect(host(p)).toHaveCount(0);

  await p.goto('https://hikka.io/notes-other');
  await p.click('#bell');
  await p.waitForTimeout(800);
  await expect(host(p)).toHaveCount(0);
  await p.close();
});

test('шторка на телефоні — ті самі пункти; вимикач «У сповіщеннях Hikka» ховає', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-drawer');
  await p.click('#bell');
  await expect(host(p).locator('.hp-dnotes__item')).toHaveCount(2);

  await sw.evaluate(async () => {
    const cur = (await chrome.storage.local.get('hp:dubPrefs'))['hp:dubPrefs'] ?? {};
    await chrome.storage.local.set({ 'hp:dubPrefs': { on: true, badge: true, notify: false, ...cur, hikka: false } });
  });
  await expect(host(p)).toHaveCount(0);
  await sw.evaluate(async () => {
    const cur = (await chrome.storage.local.get('hp:dubPrefs'))['hp:dubPrefs'];
    await chrome.storage.local.set({ 'hp:dubPrefs': { ...cur, hikka: true } });
  });
  await expect(host(p).locator('.hp-dnotes__item')).toHaveCount(2);
  await p.close();
});

test('«Прочитати всі» Hikka позначає й наші пункти; своя «Прочитати» — групу', async () => {
  const seenAll = () =>
    sw.evaluate(async () => {
      const m = (await chrome.storage.local.get('hp:dubs'))['hp:dubs'];
      return Object.values(m as Record<string, { n: number; seen: number }>).every((t) => t.seen >= t.n);
    });
  const reset = () =>
    sw.evaluate(async () => {
      const m = (await chrome.storage.local.get('hp:dubs'))['hp:dubs'];
      m['new-show'].seen = 3;
      await chrome.storage.local.set({ 'hp:dubs': m });
    });
  await reset();
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-menu');
  await p.click('#bell');
  await expect(host(p).locator('.hp-dnotes__item')).not.toHaveCount(0);
  await p.getByRole('button', { name: 'Прочитати всі' }).click();
  await expect.poll(seenAll).toBe(true);
  await expect(host(p)).toHaveCount(0);

  // Кнопки Hikka немає (у неї самої все прочитано) — своя «Прочитати» в групі.
  await reset();
  await p.goto('https://hikka.io/notes-drawer');
  await p.click('#bell');
  await host(p).locator('.hp-dnotes__read').click();
  await expect.poll(seenAll).toBe(true);
  await expect(host(p)).toHaveCount(0);
  await p.close();
});
