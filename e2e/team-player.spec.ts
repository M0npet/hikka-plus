/*
 * Меню «Озвучка»: плеєри команди — кнопки: клік одразу вмикає цю команду в цьому плеєрі.
 * Плеєр сам перейшов на серію 2 (Fenix) — інша команда відкривається на серії 2; вибір пам'ятається після F5.
 */
import { chromium, expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, TEAM, installMock } from './mock';
const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test('плеєр у меню «Озвучка» — кнопка: інша команда й цей плеєр одразу', async () => {
  const c = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(c);
  const TEAM2 = 'Друга команда';
  await c.route(`https://api.mikai.me/public/v1/anime/hikka:${SLUG}/player`, (r) =>
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        ok: true,
        result: {
          anime: { ids: { mikai: 1, slug: 'frieren', hikka: SLUG } },
          licensed: false,
          license: null,
          releases: [
            {
              id: 't_5:voice',
              kind: 'voice',
              teams: [{ id: 5, name: TEAM, avatar: null }],
              episodes: [1, 2].map((n) => ({
                number: n,
                sources: [{ provider: 'fenix', embedUrl: `https://fenixplay.xyz/vod/test-${n}` }],
              })),
            },
            {
              id: 't_6:voice',
              kind: 'voice',
              teams: [{ id: 6, name: TEAM2, avatar: null }],
              episodes: [1, 2].map((n) => ({
                number: n,
                sources: [{ provider: 'fenix', embedUrl: `https://fenixplay.xyz/vod/two-${n}` }],
              })),
            },
          ],
        },
      }),
    }),
  );
  if (!c.serviceWorkers().length) await c.waitForEvent('serviceworker');
  const page = await c.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const watch = page.locator('hikka-plus-watch');
  const hasFrame = (s: string) => page.frames().some((f) => f.url().startsWith(`https://fenixplay.xyz/vod/${s}`));
  await expect.poll(() => hasFrame('test-1'), { timeout: 20_000 }).toBe(true);

  // Fenix сам перейшов на серію 2: iframe той самий, але для іншої команди вантажимо вже серію 2.
  const f1 = page.frames().find((f) => f.url().startsWith('https://fenixplay.xyz/vod/test-1'))!;
  await f1.evaluate(() =>
    parent.postMessage({ fenix: true, event: 'episode_change', episode: 2, time: 0, duration: 1440 }, '*'),
  );
  // Серія 2 відмічена: «Попередня серія» стала доступною.
  await expect(watch.locator('.hp-watch__tools--left').getByRole('button', { name: 'Попередня серія' })).toBeEnabled({
    timeout: 5_000,
  });

  await watch.getByRole('button', { name: 'Озвучка' }).click();
  const opts = watch.getByRole('option');
  await expect(opts).toHaveCount(2);
  // Поточна команда — її плеєр позначено.
  await expect(opts.filter({ hasText: TEAM }).getByRole('button', { name: 'Fenix' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const other = opts.filter({ hasText: TEAM2 }).getByRole('button', { name: 'Fenix' });
  await expect(other).toHaveAttribute('aria-pressed', 'false');
  await other.click();
  // Меню закрилося, увімкнено другу команду в цьому плеєрі.
  await expect(watch.getByRole('listbox')).toHaveCount(0);
  await expect.poll(() => hasFrame('two-2'), { timeout: 10_000 }).toBe(true);
  await expect(watch.locator('.hp-watch__tools--left')).toContainText(TEAM2);
  // Вибір запам'ятався: після F5 — та сама команда.
  await page.reload();
  await expect.poll(() => hasFrame('two-'), { timeout: 20_000 }).toBe(true);
  await expect(watch.locator('.hp-watch__tools--left')).toContainText(TEAM2);
  await c.close();
});
