// Замінює скріншоти сторінки AMO на store/amo/screenshots/*.png (підписи — captions.json).
// Запуск: AMO_API_KEY=… AMO_API_SECRET=… node store/amo/previews.mjs [--dry] [--replace a.png,b.png]
// Можна запускати повторно: залиті кадри впізнає за підписом, доливає решту, потім видаляє старі й дублі.
// Перезняли кадр, а підпис той самий, — `--replace <файл>`: зальє його заново, а старий з тим підписом видалить.
// AMO дає лише кілька змін на годину — на довгому 429 скрипт виходить, запустіть ще раз пізніше.
// API: https://mozilla.github.io/addons-server/topics/api/addons.html (Preview Create/Edit/Delete).
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ADDON = 'hikka-plus@m0npet';
const API = `https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(ADDON)}`;
const DIR = join(dirname(fileURLToPath(import.meta.url)), 'screenshots');
const dry = process.argv.includes('--dry');
const argReplace = process.argv[process.argv.indexOf('--replace') + 1];
const replace = new Set(process.argv.includes('--replace') && argReplace ? argReplace.split(',').map((f) => f.trim()) : []);
const key = (process.env.AMO_API_KEY ?? '').trim();
const secret = (process.env.AMO_API_SECRET ?? '').trim();
if (!key || !secret) throw new Error('Немає AMO_API_KEY / AMO_API_SECRET');

const b64 = (s) => Buffer.from(s).toString('base64url');
function jwt() {
  const iat = Math.floor(Date.now() / 1000);
  const body = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iss: key, jti: randomUUID(), iat, exp: iat + 60 }))}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const GAP = 3000; // пауза між запитами, щоб рідше впиратися в 429
const t0 = Date.now();
const log = (s) => console.log(`[${Math.round((Date.now() - t0) / 1000)} с] ${s}`);
async function api(path, init = {}) {
  let r, text;
  for (let i = 0; ; i++) {
    await sleep(GAP);
    r = await fetch(API + path, {
      ...init,
      headers: { ...init.headers, Authorization: `JWT ${jwt()}` },
      signal: AbortSignal.timeout(90_000),
    });
    text = await r.text();
    if (r.status !== 429 || i >= 8) break;
    // AMO обмежує частоту: «Expected available in N seconds».
    const s = Number(r.headers.get('retry-after')) || Number(/in (\d+) second/.exec(text)?.[1]) || 60;
    if (s > 15 * 60) throw new Error(`AMO просить чекати ${Math.round(s / 60)} хв (${path}) — запустіть пізніше`);
    log(`429 — чекаю ${s + 2} с`);
    await sleep((s + 2) * 1000);
  }
  if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${r.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}

const captions = JSON.parse(await readFile(join(DIR, 'captions.json'), 'utf8'));
const files = Object.keys(captions);
const capOf = (p) => p.caption?.uk ?? '';
const ukOf = (f) => captions[f].uk;
const addon = await api('/');
const prev = addon.previews ?? [];
log(`Зараз на AMO: ${prev.length} скріншотів; потрібно: ${files.length}`);
// Уже залиті наші кадри впізнаємо за підписом (перший на підпис), решта — старі або дублі.
const have = new Map();
for (const f of replace) if (!captions[f]) throw new Error(`--replace: ${f} немає в captions.json`);
const replaced = new Set([...replace].map(ukOf));
for (const p of prev)
  if (files.some((f) => ukOf(f) === capOf(p)) && !replaced.has(capOf(p)) && !have.has(capOf(p))) have.set(capOf(p), p);
const extra = prev.filter((p) => have.get(capOf(p)) !== p);
log(`Наших уже: ${have.size}; зайвих (старі, дублі, без підпису, замінені): ${extra.length}`);
if (dry) {
  for (const p of prev) log(`  ${p.id} pos=${p.position} caption=${JSON.stringify(p.caption)}`);
  process.exit(0);
}

for (const [i, f] of files.entries()) {
  const p = have.get(ukOf(f));
  if (p) {
    const want = captions[f];
    const capOk = Object.entries(want).every(([l, s]) => p.caption?.[l] === s);
    if (p.position !== i || !capOk) {
      await api(`/previews/${p.id}/`, jsonPatch(capOk ? { position: i } : { caption: want, position: i }));
      log(`~ ${f} (${p.id}): ${capOk ? 'позиція' : 'підпис'}`);
    }
    continue;
  }
  const fd = new FormData();
  fd.append('image', new Blob([await readFile(join(DIR, f))], { type: 'image/png' }), f);
  const n = await api('/previews/', { method: 'POST', body: fd });
  // Підпис одразу, uk + en-US (мова листингу за замовчуванням; лише uk AMO мовчки не зберігає): без нього повторний запуск не впізнає кадр і залиє ще раз.
  await api(`/previews/${n.id}/`, jsonPatch({ caption: captions[f], position: i }));
  log(`+ ${f} → ${n.id}`);
}
for (const p of extra) {
  await api(`/previews/${p.id}/`, { method: 'DELETE' });
  log(`− ${p.id} «${capOf(p).slice(0, 40)}»`);
}
const after = await api('/');
log(`Готово: ${after.previews.length} скріншотів`);

function jsonPatch(body) {
  return { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
