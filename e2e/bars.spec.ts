/*
 * E2E: підсвітка в чорних смугах самого плеєра (src/frame/bars.ts) і iframe без title (підказка Firefox висіла над
 * плеєром). Фрейм Fenix — свій: відео 4:3 з canvas.captureStream() на всю рамку 16:9 → смуги ліворуч і праворуч;
 * відео, зменшене transform: scale (так масштабує Moon), — смуги з усіх боків, точно по краю картинки.
 */
import { chromium, expect, test, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

// Кадр: ліва половина червона, права синя — ліва смуга має світитися червоним, права синім.
const frame = `<!doctype html><html><body style="margin:0;background:#000;overflow:hidden">
<video id="v" muted autoplay playsinline style="display:block;width:100vw;height:100vh;background:#000"></video>
<div id="controls" style="position:absolute;left:0;right:0;bottom:0;height:40px;background:#333"></div>
<script>
  const c = document.createElement('canvas'); c.width = 320; c.height = 240;
  const x = c.getContext('2d');
  let t = 0;
  setInterval(() => { t++; x.fillStyle = '#f00'; x.fillRect(0, 0, 160, 240); x.fillStyle = '#00f'; x.fillRect(160, 0, 160, 240);
    x.fillStyle = '#fff'; x.fillRect(150 + (t % 10), 110, 20, 20); }, 50);
  const v = document.getElementById('v');
  v.srcObject = c.captureStream(20);
  v.play();
  const send = (event, time) => parent.postMessage({ fenix: true, event, time, duration: 1440 }, '*');
  send('ready', 0); send('loaded', 0);
</script></body></html>`;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [
      `--disable-extensions-except=${EXT}`,
      `--load-extension=${EXT}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  await installMock(context);
  await context.route('https://fenixplay.xyz/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: frame }),
  );
  if (!context.serviceWorkers().length) await context.waitForEvent('serviceworker');
});

test.afterAll(async () => {
  await context?.close();
});

const fenix = async (): Promise<Frame> => {
  await expect
    .poll(() => page.frames().some((f) => f.url().startsWith('https://fenixplay.xyz/')), { timeout: 15_000 })
    .toBe(true);
  return page.frames().find((f) => f.url().startsWith('https://fenixplay.xyz/'))!;
};

/** Середній колір смуги (канвас у Shadow DOM `hikka-plus-bars`). */
const stripColor = (f: Frame, s: string) =>
  f.evaluate((side) => {
    const c = document
      .querySelector('hikka-plus-bars')
      ?.shadowRoot?.querySelector<HTMLCanvasElement>(`canvas[data-s=${side}]`);
    if (!c || c.style.display === 'none' || !c.width) return null;
    const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let r = 0;
    let b = 0;
    for (let i = 0; i < px.length; i += 4) {
      r += px[i]!;
      b += px[i + 2]!;
    }
    const n = px.length / 4;
    return { r: Math.round(r / n), b: Math.round(b / n), w: parseFloat(c.style.width) };
  }, s);

test('смуги плеєра світяться кольором краю кадру; iframe без title', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const f = await fenix();
  await expect(page.locator('hikka-plus-watch').locator('iframe[name="hikka-plus"]')).not.toHaveAttribute('title', /./);
  await expect(page.locator('hikka-plus-watch').locator('iframe[name="hikka-plus"]')).toHaveAttribute(
    'aria-label',
    /серія 1/,
  );

  // Host — одразу після <video>, тож панель плеєра (далі в розмітці) лишається поверх.
  await expect
    .poll(() => f.evaluate(() => document.querySelector('video')?.nextElementSibling?.tagName ?? ''))
    .toBe('HIKKA-PLUS-BARS');
  await expect.poll(async () => (await stripColor(f, 'l'))?.r ?? 0).toBeGreaterThan(150);
  const l = (await stripColor(f, 'l'))!;
  const r = (await stripColor(f, 'r'))!;
  expect(l.b).toBeLessThan(80);
  expect(r.b).toBeGreaterThan(150);
  expect(r.r).toBeLessThan(80);
  // Ширина смуги = (ширина рамки − висота × 4/3) / 2.
  const exp = await f.evaluate(() => (innerWidth - (innerHeight * 4) / 3) / 2);
  expect(Math.abs(l.w - exp)).toBeLessThan(2);
  expect(await stripColor(f, 't')).toBeNull();
  expect(await f.evaluate(() => getComputedStyle(document.querySelector('hikka-plus-bars')!).pointerEvents)).toBe(
    'none',
  );
});

test('відео зменшене transform: scale — смуги по краю картинки з усіх боків', async () => {
  const f = await fenix();
  await f.evaluate(() => (document.querySelector('video')!.style.transform = 'scale(0.8)'));
  // ResizeObserver масштабу не бачить — смуги перераховує наступний кадр.
  await expect.poll(async () => (await stripColor(f, 't'))?.w ?? 0).toBeGreaterThan(0);
  const box = (side: string) =>
    f.evaluate((s) => {
      const r = document
        .querySelector('hikka-plus-bars')!
        .shadowRoot!.querySelector(`canvas[data-s=${s}]`)!
        .getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom };
    }, side);
  const [W, H] = await f.evaluate(() => [innerWidth, innerHeight]);
  const imgW = H * 0.8 * (4 / 3);
  const imgL = (W! - imgW) / 2;
  const imgT = H! * 0.1;
  const l = await box('l');
  const r = await box('r');
  const t = await box('t');
  const b = await box('b');
  expect(Math.abs(l.l)).toBeLessThan(2);
  expect(Math.abs(l.r - imgL)).toBeLessThan(2);
  expect(Math.abs(l.t - imgT)).toBeLessThan(2);
  expect(Math.abs(r.l - (imgL + imgW))).toBeLessThan(2);
  expect(Math.abs(r.r - W!)).toBeLessThan(2);
  expect(Math.abs(t.t)).toBeLessThan(2);
  expect(Math.abs(t.b - imgT)).toBeLessThan(2);
  expect(Math.abs(t.l - imgL)).toBeLessThan(2);
  expect(Math.abs(b.t - (H! - imgT))).toBeLessThan(2);
  await f.evaluate(() => (document.querySelector('video')!.style.transform = ''));
  await expect.poll(async () => (await stripColor(f, 't'))?.w ?? 0).toBe(0);
});

test('вимкнули «Підсвітку» — смуг немає', async () => {
  const f = await fenix();
  await context.serviceWorkers()[0]!.evaluate(async () => {
    const cur = (await chrome.storage.local.get('hp:watchPrefs'))['hp:watchPrefs'] ?? {};
    await chrome.storage.local.set({ 'hp:watchPrefs': { ...cur, ambient: false } });
  });
  await expect.poll(() => f.evaluate(() => document.querySelectorAll('hikka-plus-bars').length)).toBe(0);
});
