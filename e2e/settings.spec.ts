/*
 * E2E вікна налаштувань (popup і вкладка): перехід між розділами, відкриття розділу за #hash
 * (так його відкривають фон і кнопки на hikka.io), перемикач зберігається у сховищі.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SEARCH_INDEX } from '../src/settings/search-index';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let sw: Worker;
let id: string;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  id = new URL(sw.url()).host;
});

test.afterAll(async () => {
  await context?.close();
});

/** Кнопка розділу — і в бічному меню (tab), і в старих вкладках (radio). */
const sectionBtn = (p: Page, name: string) =>
  p.getByRole('tab', { name, exact: true }).or(p.getByRole('radio', { name, exact: true }));

/** Чим упізнати розділ: заголовок, який є лише в ньому. */
const MARK: [string, string][] = [
  ['Головна', 'Що нового'],
  ['Джерела', 'Лише посилання'],
  ['Hikka', 'Між пристроями'],
  ['Читалка', 'Показувати читалку'],
  ['Плеєр', 'Показувати плеєр'],
  ['Дані', 'Резервна копія'],
];

test('popup: кожен розділ відкривається кнопкою меню', async () => {
  const p = await context.newPage();
  await p.setViewportSize({ width: 400, height: 600 });
  await p.goto(`chrome-extension://${id}/popup.html`);
  for (const [name, mark] of MARK) {
    await sectionBtn(p, name).click();
    await expect(p.getByText(mark).first()).toBeVisible();
  }
  await p.close();
});

test('вкладка: розділ за #hash (так відкривають фон і hikka.io)', async () => {
  const p = await context.newPage();
  for (const [hash, mark] of [
    ['data', 'Резервна копія'],
    ['player', 'Показувати плеєр'],
    ['hikka', 'Між пристроями'],
    ['reader', 'Показувати читалку'],
  ]) {
    await p.goto(`chrome-extension://${id}/options.html#${hash}`);
    await p.reload();
    await expect(p.getByText(mark).first()).toBeVisible();
  }
  await p.close();
});

test('перемикач у розділі пишеться у сховище', async () => {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#player`);
  const sw1 = p.getByRole('switch', { name: 'Підсвітка', exact: true });
  const row = p
    .locator('.hp-setrow')
    .filter({ hasText: /^Підсвітка/ })
    .first();
  const sw2 = sw1.or(row.getByRole('switch'));
  await expect(sw2.first()).toHaveAttribute('aria-checked', 'true');
  await sw2.first().click();
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:watchPrefs').then((r) => r['hp:watchPrefs']?.ambient)))
    .toBe(false);
  await p.close();
});

test('бічне меню: адреса міняється, стрілки гортають розділи', async () => {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#hikka`);
  await p.getByRole('tab', { name: 'Дані', exact: true }).click();
  await expect(p).toHaveURL(/#data$/);
  await expect(p.getByText('Резервна копія').first()).toBeVisible();
  await p.keyboard.press('ArrowUp');
  await expect(p.getByRole('tab', { name: 'Плеєр', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(p.getByRole('tab', { name: 'Плеєр', exact: true })).toBeFocused();
  await expect(p).toHaveURL(/#player$/);
  await p.reload();
  await expect(p.getByText('Показувати плеєр').first()).toBeVisible();
  await p.close();
});

test('пояснення — за кнопкою ⓘ, розкривається й описує перемикач', async () => {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#player`);
  const row = p.locator('.hp-setrow[data-k="Показувати плеєр"]');
  const hint = row.getByText('Блок «Перегляд» на сторінці аніме');
  await expect(row.getByRole('switch')).toBeVisible();
  await expect(hint).toHaveCount(0);
  const info = row.getByRole('button', { name: 'Пояснення' });
  await info.click();
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await expect(hint).toBeVisible();
  const hid = await hint.getAttribute('id');
  await expect(row.getByRole('switch')).toHaveAttribute('aria-describedby', hid!);
  await info.click();
  await expect(hint).toHaveCount(0);
  // Заголовок з поясненням — так само.
  await p.getByRole('tab', { name: 'Дані', exact: true }).click();
  await expect(p.getByText('Вхід у Hikka в копію не йде', { exact: false })).toHaveCount(0);
  await p.getByRole('heading', { name: 'Резервна копія' }).getByRole('button', { name: 'Пояснення' }).click();
  await expect(p.getByText('Вхід у Hikka в копію не йде', { exact: false })).toBeVisible();
  await p.close();
});

test('пошук: результат відкриває розділ, прокручує й підсвічує рядок', async () => {
  const p = await context.newPage();
  await p.setViewportSize({ width: 400, height: 600 });
  await p.goto(`chrome-extension://${id}/popup.html`);
  const box = p.getByRole('searchbox', { name: 'Пошук налаштувань' });
  await box.fill('пристро');
  const hit = p.locator('.hp-find__item', { hasText: 'Підсвітка пристроїв (експериментально)' });
  await expect(hit).toContainText('Плеєр');
  await hit.click();
  await expect(box).toHaveValue('');
  await expect(p.getByRole('tab', { name: 'Плеєр', exact: true })).toHaveAttribute('aria-selected', 'true');
  const row = p.locator('[data-k="Підсвітка пристроїв (експериментально)"]');
  await expect(row).toHaveAttribute('data-flash', '');
  await expect(row).toBeInViewport();
  await expect(row.getByRole('switch')).toBeFocused();
  // Поле лише однієї вкладки читалки — відкривається й вкладка.
  await box.fill('напрям гортання');
  await box.press('Enter');
  await expect(p.getByRole('radio', { name: 'Манґа', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(p.locator('[data-k="Напрям гортання"]')).toBeInViewport();
  // Нічого не знайдено й Esc.
  await box.fill('щоцьогонемає');
  await expect(p.getByText('нічого немає')).toBeVisible();
  await box.press('Escape');
  await expect(box).toHaveValue('');
  await expect(p.locator('#hp-panel')).toBeVisible();
  await p.close();
});

test('індекс пошуку знає кожен рядок кожного розділу', async () => {
  const p = await context.newPage();
  const known = new Set(SEARCH_INDEX.map((e) => `${e.s}|${e.k}`));
  const missing: string[] = [];
  for (const s of ['sources', 'hikka', 'reader', 'player', 'data']) {
    await p.goto(`chrome-extension://${id}/options.html#${s}`);
    await p.reload();
    await expect(p.locator('#hp-panel [data-k]').first()).toBeVisible();
    const tabs = s === 'reader' ? ['Ранобе', 'Манґа', 'Манхва'] : [null];
    for (const tab of tabs) {
      if (tab) await p.locator('#hp-panel').getByRole('radio', { name: tab, exact: true }).click();
      for (const k of await p
        .locator('#hp-panel [data-k]')
        .evaluateAll((els) => els.map((e) => e.getAttribute('data-k')!)))
        if (!known.has(`${s}|${k}`)) missing.push(`${s}|${k}`);
    }
  }
  expect(missing, 'додайте в src/settings/search-index.ts').toEqual([]);
  await p.close();
});
