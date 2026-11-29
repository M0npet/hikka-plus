// Замінює скріншоти сторінки AMO на store/amo/screenshots/*.png (підписи — captions.json).
// Запуск: AMO_API_KEY=… AMO_API_SECRET=… node store/amo/previews.mjs [--dry]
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
async function api(path, init = {}) {
  const r = await fetch(API + path, { ...init, headers: { ...init.headers, Authorization: `JWT ${jwt()}` } });
  const text = await r.text();
  if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${r.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}

const captions = JSON.parse(await readFile(join(DIR, 'captions.json'), 'utf8'));
const files = Object.keys(captions);
const addon = await api('/');
const old = (addon.previews ?? []).map((p) => p.id);
console.log(`Зараз на AMO: ${old.length} скріншотів (${old.join(', ')}); нових: ${files.length}`);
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
  console.log(`+ ${f} → ${p.id}`);
}
for (const id of old) {
  await api(`/previews/${id}/`, { method: 'DELETE' });
  console.log(`− старий ${id}`);
}
const after = await api('/');
console.log(`Готово: ${after.previews.length} скріншотів`);
