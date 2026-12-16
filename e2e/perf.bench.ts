/*
 * Замір продуктивності на моку hikka.io: `npm run perf` (не входить у `npm run e2e`).
 *
 * Той самий сценарій у браузері без розширення і з ним — різниця й є ціною розширення. Міряємо роботу головного
 * потоку сторінки (скрипти, стилі, розкладка — Performance.getMetrics; скрипти розширення виконуються в тому ж потоці)
 * і малювання з трасування (растр, підготовка шарів — там видно SVG-іній, розмиття скла, анімації). Хмара без
 * відеокарти: абсолютні числа завищені, порівнювати можна лише прогони між собою. Таблиця — у консоль, числа — у
 * .output/perf/last.json; попередній прогін стає «до» для наступного.
 *
 * Сценарії: каталог із CARDS постерами (частина — «Дивлюсь» з новими серіями, половина — з українським постером),
 * сторінка тайтлу з плеєром. Фази: поява, прокрутка, наведення, «Hikka перемальовує DOM», простій.
 */
import { chromium, test, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { SLUG, installMock } from './mock';

// HP_PERF_EXT=<папка chrome-mv3> — замір іншої збірки (напр. попередньої версії) тим самим сценарієм.
const EXT = process.env.HP_PERF_EXT || fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const OUT = fileURLToPath(new URL('../.output/perf', import.meta.url));
const CARDS = Number(process.env.HP_PERF_CARDS || 300);
const WATCHING = 40;
const RUNS = Number(process.env.HP_PERF_RUNS || 3);
// Для розбору, хто що коштує: HP_PERF_PREFS='{"hp:frost":{"on":false}}' — дописати в сховище розширення;
// HP_PERF_ONLY=catalog — лише один сценарій; HP_PERF_BARE=0 — без прогонів «без розширення» (беремо з last.json).
const PREFS = JSON.parse(process.env.HP_PERF_PREFS || '{}') as Record<string, unknown>;
const ONLY = process.env.HP_PERF_ONLY;
const BARE = process.env.HP_PERF_BARE !== '0';

// ---------- картинки постерів: PNG із шумом (погано стискається й декодується, як справжнє фото) ----------

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function poster(seed: number, w = 230, h = 328): Buffer {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 233280 + 1) % 2147483647) / 2147483647) * 40;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = (((seed * 53) % 200) + (x * 40) / w + rnd()) & 255;
      raw[o + 1] = (((seed * 97) % 160) + (y * 60) / h + rnd()) & 255;
      raw[o + 2] = (((seed * 31) % 180) + rnd()) & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const POSTERS = Array.from({ length: 24 }, (_, i) => poster(i + 1));

// ---------- контекст: з розширенням чи без; мок hikka.io + постери + пакет Mikai ----------

type Kind = 'bare' | 'ext';

async function launch(kind: Kind): Promise<BrowserContext> {
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: kind === 'ext' ? [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] : [],
  });
  await installMock(context);
  const img = (n: number) => ({ status: 200, contentType: 'image/png', body: POSTERS[n % POSTERS.length]! });
  await context.route(/^https:\/\/hikka\.io\/img\/p-(\d+)\.png$/, (r) =>
    r.fulfill(img(Number(/p-(\d+)/.exec(r.request().url())![1]))),
  );
  await context.route(/^https:\/\/images\.mikai\.me\//, (r) =>
    r.fulfill(img(Number(/(\d+)/.exec(r.request().url())?.[1] ?? 0) + 7)),
  );
  // Пакет Mikai: у кожного другого тайтлу — український постер.
  await context.route(/^https:\/\/api\.mikai\.me\/public\/v1\/anime\/batch/, (r) => {
    const ids = (new URL(r.request().url()).searchParams.get('ids') ?? '').split(',');
    const result: Record<string, unknown> = {};
    for (const id of ids) {
      const n = Number(id.split('-')[1]);
      if (n % 2) continue;
      const pic = { webp: `https://images.mikai.me/ua/${n}.webp` };
      result[id] = {
        ids: { mikai: n },
        images: { uaPoster: { author: 'uaposters', images: { medium: pic, big: pic } } },
      };
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result }) });
  });
  if (kind === 'ext') {
    const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    // Зима явно (тест не залежить від місяця); решта — типові налаштування користувача.
    await sw.evaluate((p) => chrome.storage.local.set({ 'hp:season': 'snowfall', ...p }), PREFS);
  }
  return context;
}

// ---------- вимір фази: метрики головного потоку + трасування ----------

type Row = Record<string, number>;
const TRACE = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'blink'];
// Події трасування, які підсумовуємо (мс). Вкладені рахуються в обох, тож порівнювати — рядок із рядком.
const EVENTS: Record<string, string[]> = {
  raster: ['RasterTask'],
  decode: ['ImageDecodeTask', 'Decode Image'],
  paint: ['Paint'],
  prepaint: ['PrePaint', 'Layerize', 'UpdateLayerTree'],
};

async function metrics(cdp: CDPSession): Promise<Row> {
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(m.map((x) => [x.name, x.value]));
}

async function traced(cdp: CDPSession, fn: () => Promise<void>): Promise<Row> {
  await cdp.send('Tracing.start', {
    transferMode: 'ReturnAsStream',
    traceConfig: { includedCategories: TRACE, excludedCategories: ['*'] },
  });
  await fn();
  const stream = new Promise<string>((res) => {
    const on = (e: { stream?: string }) => {
      cdp.off('Tracing.tracingComplete', on);
      res(e.stream!);
    };
    cdp.on('Tracing.tracingComplete', on);
  });
  await cdp.send('Tracing.end');
  const handle = await stream;
  let data = '';
  for (;;) {
    const r = await cdp.send('IO.read', { handle, size: 1 << 22 });
    data += r.base64Encoded ? Buffer.from(r.data, 'base64').toString() : r.data;
    if (r.eof) break;
  }
  await cdp.send('IO.close', { handle });
  const parsed = JSON.parse(data) as { traceEvents?: { name: string; ph: string; dur?: number }[] };
  const events = Array.isArray(parsed) ? parsed : (parsed.traceEvents ?? []);
  const out: Row = {};
  for (const [k, names] of Object.entries(EVENTS))
    out[k] = events.filter((e) => e.ph === 'X' && names.includes(e.name)).reduce((s, e) => s + (e.dur ?? 0), 0) / 1000;
  return out;
}

async function phase(cdp: CDPSession, fn: () => Promise<void>): Promise<Row> {
  const a = await metrics(cdp);
  const tr = await traced(cdp, fn);
  const b = await metrics(cdp);
  const ms = (k: string) => (b[k]! - a[k]!) * 1000;
  return {
    script: ms('ScriptDuration'),
    style: ms('RecalcStyleDuration'),
    layout: ms('LayoutDuration'),
    task: ms('TaskDuration'),
    ...tr,
    styleN: b.RecalcStyleCount! - a.RecalcStyleCount!,
    layoutN: b.LayoutCount! - a.LayoutCount!,
    heapMB: b.JSHeapUsedSize! / 1e6,
    nodes: b.Nodes!,
  };
}

// ---------- сценарії ----------

/** Картки як у Hikka: div[data-slot=aspect-ratio] > a > img + назва (hikka-next poster-card.tsx). */
function injectCards(n: number) {
  const g = document.createElement('div');
  g.id = 'cards';
  g.style.cssText =
    'display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px;max-width:1280px;margin:16px auto;padding:0 16px';
  let html = '';
  for (let i = 0; i < n; i++)
    html +=
      `<div><div data-slot="aspect-ratio" style="position:relative;aspect-ratio:0.7/1;overflow:hidden;border-radius:8px">` +
      `<a href="/anime/t-${i}" style="position:absolute;inset:0"><img src="https://hikka.io/img/p-${i}.png" style="width:100%;height:100%;object-fit:cover"></a></div>` +
      `<a href="/anime/t-${i}" style="display:block;font:14px sans-serif;margin-top:6px">Тайтл ${i}</a></div>`;
  g.innerHTML = html;
  document.body.append(g);
  const t = document.createElement('div');
  t.id = 'ticker';
  document.body.prepend(t);
}

/** Знімок кешу Hikka від мосту: перші WATCHING — «Дивлюсь», вийшло більше, ніж переглянуто. */
function snapshot(n: number) {
  const rows = Array.from({ length: n }, (_, i) => [`t-${i}`, 8, 12, 'ongoing', 5, 'watching']);
  document.dispatchEvent(new CustomEvent('hikka-plus:cards', { detail: JSON.stringify(rows) }));
}

/** Hikka постійно перемальовує DOM (таймери, віджети, запити): зміна тексту й вузол туди-назад. */
function churn(ms: number) {
  return new Promise<void>((res) => {
    let n = 0;
    const t = setInterval(() => {
      const el = document.getElementById('ticker')!;
      el.textContent = `tick ${n}`;
      const x = document.createElement('span');
      document.body.append(x);
      x.remove();
      if (n % 5 === 0) {
        const rows = Array.from({ length: 40 }, (_, i) => [`t-${i}`, 8, 12, 'ongoing', 5, 'watching']);
        document.dispatchEvent(new CustomEvent('hikka-plus:cards', { detail: JSON.stringify(rows) }));
      }
      if (++n * 200 >= ms) {
        clearInterval(t);
        res();
      }
    }, 200);
  });
}

async function scroll(page: Page, steps: number) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(50);
  }
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(50);
  }
}

async function catalog(context: BrowserContext): Promise<Record<string, Row>> {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto('https://hikka.io/anime');
  await page.waitForTimeout(1500);
  const r: Record<string, Row> = {};
  r.load = await phase(cdp, async () => {
    await page.evaluate(injectCards, CARDS);
    await page.evaluate(snapshot, WATCHING);
    await page.waitForTimeout(4000);
  });
  r.scroll = await phase(cdp, () => scroll(page, 30));
  r.hover = await phase(cdp, async () => {
    const boxes = page.locator('#cards [data-slot="aspect-ratio"]');
    for (let i = 0; i < 18; i++) {
      await boxes.nth(i).hover();
      await page.waitForTimeout(150);
    }
    await page.mouse.move(5, 5);
  });
  r.churn = await phase(cdp, () => page.evaluate(churn, 5000));
  r.idle = await phase(cdp, () => page.waitForTimeout(5000));
  await page.close();
  return r;
}

async function title(context: BrowserContext): Promise<Record<string, Row>> {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const r: Record<string, Row> = {};
  r.load = await phase(cdp, async () => {
    await page.goto(`https://hikka.io/anime/${SLUG}`);
    await page.waitForTimeout(5000);
  });
  r.scroll = await phase(cdp, () => scroll(page, 10));
  r.idle = await phase(cdp, () => page.waitForTimeout(5000));
  await page.close();
  return r;
}

// ---------- зведення ----------

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};
function merge(runs: Record<string, Row>[]): Record<string, Row> {
  const out: Record<string, Row> = {};
  for (const ph of Object.keys(runs[0]!)) {
    out[ph] = {};
    for (const k of Object.keys(runs[0]![ph]!)) out[ph]![k] = median(runs.map((r) => r[ph]![k]!));
  }
  return out;
}

const COLS = ['script', 'style', 'layout', 'raster', 'paint', 'prepaint', 'decode', 'styleN', 'layoutN'];
const f = (x: number | undefined) => (x === undefined ? '' : x.toFixed(x >= 100 ? 0 : 1)).padStart(7);

test('продуктивність: без розширення / з розширенням', async () => {
  const res: Record<Kind, Record<string, Record<string, Row>[]>> = { bare: {}, ext: {} };
  const kinds: Kind[] = BARE ? ['bare', 'ext'] : ['ext'];
  for (let i = 0; i < RUNS; i++)
    for (const kind of kinds) {
      const context = await launch(kind);
      // Перший запуск розширення пише сховище, ставить будильники — даємо осісти, як у живого користувача.
      await new Promise((r) => setTimeout(r, 2000));
      if (!ONLY || ONLY === 'catalog') (res[kind].catalog ??= []).push(await catalog(context));
      if (!ONLY || ONLY === 'title') (res[kind].title ??= []).push(await title(context));
      await context.close();
    }
  type Result = Record<string, Record<string, Record<string, Row>>>;
  fs.mkdirSync(OUT, { recursive: true });
  const lastPath = `${OUT}/last.json`;
  const prev = fs.existsSync(lastPath) ? (JSON.parse(fs.readFileSync(lastPath, 'utf8')) as Result) : undefined;
  const now: Result = { bare: {}, ext: {} };
  for (const kind of kinds) for (const [sc, runs] of Object.entries(res[kind])) now[kind]![sc] = merge(runs);
  // Без власних прогонів «без розширення» — числа з попереднього заміру.
  if (!BARE) now.bare = prev?.bare ?? {};
  if (prev) fs.writeFileSync(`${OUT}/prev.json`, JSON.stringify(prev, null, 1));
  fs.writeFileSync(lastPath, JSON.stringify(now, null, 1));

  const lines: string[] = [];
  lines.push(
    `карток: ${CARDS}, прогонів: ${RUNS} (медіана), мс; «ціна» = з розширенням − без; «до» — попередній прогін`,
  );
  for (const sc of Object.keys(now.ext!)) {
    for (const ph of Object.keys(now.ext![sc]!)) {
      const b = now.bare![sc]![ph]!;
      const e = now.ext![sc]![ph]!;
      const p = prev?.ext?.[sc]?.[ph];
      const pb = prev?.bare?.[sc]?.[ph];
      lines.push(`\n${sc}/${ph}`.padEnd(16) + COLS.map((c) => c.padStart(7)).join(''));
      lines.push('  без'.padEnd(15) + COLS.map((c) => f(b[c])).join(''));
      lines.push('  з розшир.'.padEnd(15) + COLS.map((c) => f(e[c])).join(''));
      lines.push('  ціна'.padEnd(15) + COLS.map((c) => f(e[c]! - b[c]!)).join(''));
      if (p && pb) lines.push('  ціна «до»'.padEnd(15) + COLS.map((c) => f(p[c]! - pb[c]!)).join(''));
    }
    const e = now.ext![sc]!;
    const last = Object.values(e).at(-1)!;
    lines.push(
      `  купа JS ${last.heapMB!.toFixed(1)} МБ (без: ${Object.values(now.bare![sc]!).at(-1)!.heapMB!.toFixed(1)}), вузлів ${last.nodes}`,
    );
  }
  console.log(lines.join('\n'));
});
