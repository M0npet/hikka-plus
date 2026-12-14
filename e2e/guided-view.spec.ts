/*
 * E2E «Камера по панелях» (src/features/reader/guided-view.ts, panels.ts, guided-bg.ts): сторінка манґи з явними
 * панелями (PNG: дві панелі вгорі, одна широка внизу) — порядок справа наліво, камера наближає панель, стрілки
 * ведуть по панелях, після останньої — наступна сторінка, назад з першої — остання панель попередньої.
 */
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { MANGA, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

/** PNG у відтінках сірого без залежностей: білий аркуш 800×1200, панелі — чорна рамка й сіра «графіка». */
function panelsPng(): Buffer {
  const [W, H] = [800, 1200];
  const px = Buffer.alloc(W * H, 255);
  const rect = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const edge = x < x0 + 5 || x >= x1 - 5 || y < y0 + 5 || y >= y1 - 5;
        px[y * W + x] = edge ? 0 : (x * 7 + y * 3) % 60 < 12 ? 40 : 190;
      }
  };
  rect(430, 30, 770, 560); // 1 — справа вгорі
  rect(30, 30, 400, 560); // 2 — зліва вгорі
  rect(30, 600, 770, 1170); // 3 — унизу
  const raw = Buffer.alloc((W + 1) * H);
  for (let y = 0; y < H; y++) px.copy(raw, y * (W + 1) + 1, y * W, (y + 1) * W);
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const v of b) {
      c ^= v;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(t));
    return Buffer.concat([len, t, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // 8 біт, відтінки сірого
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  const png = panelsPng();
  await context.route(/^https:\/\/uamanga\.com\/img\/\d+-\d+\.svg$/, (r) =>
    r.fulfill({ status: 200, contentType: 'image/png', body: png }),
  );
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:settings': { manga: { guided: true, rtl: true } } }));
});
test.afterAll(async () => {
  await context?.close();
});

const img = () => page.locator('hikka-plus-reader .hp-page img');
/** Ліва межа панелі в камері (частка ширини сторінки). */
const camX = async () => Number((await img().getAttribute('data-cam'))?.split(',')[0]);
const camY = async () => Number((await img().getAttribute('data-cam'))?.split(',')[1]);

test('панелі справа наліво й згори вниз; стрілки ведуть камеру, потім сторінку, назад — остання панель', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const btn = page.locator('hikka-plus-read-button .hp-read');
  await expect(btn).toBeEnabled({ timeout: 20_000 });
  await btn.click();
  await expect(img()).toHaveAttribute('alt', 'Сторінка 1');

  // 1 — права верхня панель, наближено.
  await expect(img()).toHaveAttribute('data-cam', /.+/, { timeout: 10_000 });
  expect(await camX()).toBeGreaterThan(0.5);
  expect(await camY()).toBeLessThan(0.1);
  // Камера — transform картинки (з плавним переходом).
  await expect.poll(() => img().evaluate((i) => new DOMMatrix(getComputedStyle(i).transform).a)).toBeGreaterThan(1.2);

  // Справа наліво: «←» — вперед.
  await page.keyboard.press('ArrowLeft');
  await expect.poll(camX).toBeLessThan(0.1);
  expect(await camY()).toBeLessThan(0.1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(camY).toBeGreaterThan(0.45);
  await expect(img()).toHaveAttribute('alt', 'Сторінка 1');

  // Після останньої панелі — наступна сторінка з першої панелі.
  await page.keyboard.press('ArrowLeft');
  await expect(img()).toHaveAttribute('alt', 'Сторінка 2');
  await expect.poll(camX).toBeGreaterThan(0.5);

  // Назад з першої панелі — попередня сторінка, остання панель.
  await page.keyboard.press('ArrowRight');
  await expect(img()).toHaveAttribute('alt', 'Сторінка 1');
  await expect.poll(camY).toBeGreaterThan(0.45);
});

test('вимкнено — сторінка цілком, стрілка гортає сторінку', async () => {
  const sw = context.serviceWorkers()[0]!;
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:settings': { manga: { guided: false, rtl: true } } }));
  await expect(img()).not.toHaveAttribute('data-cam', /.+/);
  expect(await img().evaluate((i) => getComputedStyle(i).transform)).toBe('none');
  await page.keyboard.press('ArrowLeft');
  await expect(img()).toHaveAttribute('alt', 'Сторінка 2');
});
