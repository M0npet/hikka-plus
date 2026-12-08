/*
 * E2E: нові розділи — пунктами у списку «Сповіщення» Hikka (src/features/chapter-notes.tsx), під новими серіями
 * в озвучках. Сторінка — своя, маршрутом поверх моку (розмітка меню — як у e2e/dub-notes.spec.ts).
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const IMG = 'https://cdn.hikka.io/manga-poster.jpg';
const IMG2 = 'https://cdn.hikka.io/novel-poster.jpg';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="teal"/></svg>`;

const PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<button id="bell">bell</button><div id="portal"></div>
<script>
  document.getElementById('bell').onclick = () => {
    const p = document.getElementById('portal');
    p.innerHTML = '<div data-slot="dropdown-menu-content" role="menu"><div><span>Сповіщення</span></div>' +
      '<div data-slot="dropdown-menu-separator"></div><div class="overflow-y-auto"><div>Вчора</div></div></div>';
    p.firstElementChild.addEventListener('keydown', (e) => { if (e.key === 'Escape') p.innerHTML = ''; });
  };
</script></body></html>`;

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
  await context.route('https://hikka.io/notes-menu', (r) =>
    r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE }),
  );
  for (const url of [IMG, IMG2])
    await context.route(url, (r) => r.fulfill({ contentType: 'image/svg+xml', body: SVG }));
  // Запис без постера (стежили до появи постерів) — дописуємо з Hikka, коли пункт показано.
  await context.route('https://api.hikka.io/novel/old-novel', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ slug: 'old-novel', image: IMG2 }) }),
  );
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const now = Date.now();
  const track = { kind: 'manga', s: 'zenko', sn: 'Zenko', id: '1', t: '', at: now };
  await sw.evaluate(
    ({ img, now, track }) =>
      chrome.storage.local.set({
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
        'hp:dubs': {
          show: { name: 'Шоу', team: 'k', tn: 'Команда А', n: 2, seen: 1, at: now, nu: now, img },
        },
      }),
    { img: IMG, now, track },
  );
});

test.afterAll(async () => {
  await context?.close();
});

test('«Сповіщення»: нові розділи під серіями в озвучках; вимикач у «Читалка» ховає лише їх', async () => {
  const p = await context.newPage();
  await p.goto('https://hikka.io/notes-menu');
  await p.click('#bell');
  const host = p.locator('hikka-plus-chap-notes');
  const items = host.locator('.hp-dnotes__item');
  await expect(items).toHaveCount(2);
  // Порядок у прокрутці: серії, розділи, далі — список самої Hikka.
  await expect
    .poll(() =>
      p
        .locator('[data-slot="dropdown-menu-content"] .overflow-y-auto > *')
        .evaluateAll((els) => els.slice(0, 2).map((e) => e.tagName)),
    )
    .toEqual(['HIKKA-PLUS-DUB-NOTES', 'HIKKA-PLUS-CHAP-NOTES']);
  await expect(host).toContainText('Нові розділи · Hikka Plus');
  await expect(items.nth(0)).toContainText('Старе ранобе');
  await expect(items.nth(0)).toContainText('Вийшли нові розділи, останній — 40.5 на Zenko · Команда');
  await expect(items.nth(0)).toHaveAttribute('href', '/novel/old-novel');
  await expect(items.nth(0).locator('.hp-dnotes__pic > img')).toHaveAttribute('src', IMG2);
  await expect(items.nth(1)).toContainText('Вийшов розділ 12 на Zenko');
  await expect(items.nth(1)).toContainText('2 год тому');
  await expect(items.nth(1).locator('.hp-dnotes__pic > img')).toHaveAttribute('src', IMG);
  await expect(host).not.toContainText('Усе прочитано');
  expect(
    await sw.evaluate(async () => (await chrome.storage.local.get('hp:chaps'))['hp:chaps']['novel:old-novel'].img),
  ).toBe(IMG2);

  await sw.evaluate(() =>
    chrome.storage.local.set({ 'hp:chapPrefs': { on: true, badge: true, notify: false, hikka: false } }),
  );
  await expect(host).toHaveCount(0);
  await expect(p.locator('hikka-plus-dub-notes .hp-dnotes__item')).toHaveCount(1);
  await sw.evaluate(() =>
    chrome.storage.local.set({ 'hp:chapPrefs': { on: true, badge: true, notify: false, hikka: true } }),
  );
  await expect(items).toHaveCount(2);

  // Клік — перехід на тайтл, меню закривається.
  await items.nth(1).click();
  await expect(p.locator('[data-slot="dropdown-menu-content"]')).toHaveCount(0);
  await expect(p).toHaveURL(/\/manga\/new-manga$/);
  await p.close();
});
