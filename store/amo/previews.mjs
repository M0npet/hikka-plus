// Замінює скріншоти сторінки AMO на store/amo/screenshots/*.png (підписи — captions.json).
// Запуск: AMO_API_KEY=… AMO_API_SECRET=… node store/amo/previews.mjs [--dry]
// Повторний запуск безпечний: видаляє все, що було на сторінці до запуску.
// API: https://mozilla.github.io/addons-server/topics/api/addons.html (Preview Create/Edit/Delete).
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ADDON = 'hikka-plus@m0npet';
const API = `https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(ADDON)}`;
const DIR = join(dirname(fileURLToPath(import.meta.url)), 'screenshots');
const dry = process.argv.includes('--dry');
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
const addon = await api('/');
const old = (addon.previews ?? []).map((p) => p.id);
log(`Зараз на AMO: ${old.length} скріншотів (${old.join(', ')}); нових: ${files.length}`);
if (dry) process.exit(0);

let pos = 0;
for (const f of files) {
  const fd = new FormData();
  fd.append('image', new Blob([await readFile(join(DIR, f))], { type: 'image/png' }), f);
  const p = await api('/previews/', { method: 'POST', body: fd });
  await api(`/previews/${p.id}/`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caption: { uk: captions[f] }, position: pos++ }),
  });
  log(`+ ${f} → ${p.id}`);
}
for (const id of old) {
  await api(`/previews/${id}/`, { method: 'DELETE' });
  log(`− старий ${id}`);
}
const after = await api('/');
log(`Готово: ${after.previews.length} скріншотів`);
