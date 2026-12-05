/*
 * E2E «Нові серії в озвучках»: частота перевірки з налаштувань — типова 30 хв, вибір у «Плеєр» перестворює будильник
 * фону `hp-dubs` з новим періодом.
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
