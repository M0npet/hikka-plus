/*
 * E2E частота фонових перевірок: «Нові серії в озвучках» (типово 30 хв, «Плеєр») і «Нові розділи» (типово 1 год,
 * «Читалка») — вибір перестворює будильник фону (`hp-dubs`, `hp-chaps`) з новим періодом.
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';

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

const period = () => sw.evaluate(async () => (await chrome.alarms.get('hp-dubs'))?.periodInMinutes ?? 0);

test('частота перевірки: типово 30 хв, вибір перестворює будильник', async () => {
  await expect.poll(period).toBe(30);

  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#player`);
  const field = p.locator('[data-k="Як часто перевіряти"]');
  await expect(field.getByRole('radio', { name: '30 хв' })).toHaveAttribute('aria-checked', 'true');

  await field.getByRole('radio', { name: '15 хв' }).click();
  await expect.poll(period).toBe(15);
  expect(await sw.evaluate(async () => (await chrome.storage.local.get('hp:dubPrefs'))['hp:dubPrefs'].every)).toBe(15);

  await field.getByRole('radio', { name: '3 год' }).click();
  await expect.poll(period).toBe(180);
  await p.close();
});

const chapPeriod = () => sw.evaluate(async () => (await chrome.alarms.get('hp-chaps'))?.periodInMinutes ?? 0);

test('«Нові розділи»: типово раз на годину, вибір перестворює будильник', async () => {
  await expect.poll(chapPeriod).toBe(60);
  const p = await context.newPage();
  await p.goto(`chrome-extension://${id}/options.html#reader`);
  const field = p.locator('[data-k="Як часто перевіряти"]');
  await expect(field.getByRole('radio', { name: '1 год' })).toHaveAttribute('aria-checked', 'true');
  await field.getByRole('radio', { name: '30 хв' }).click();
  await expect.poll(chapPeriod).toBe(30);
  // Озвучки — свій будильник, не зачепили.
  expect(await period()).toBe(180);
  await p.close();
});
