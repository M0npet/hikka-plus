#!/usr/bin/env node
/*
 * Chrome Web Store: завантажити zip і відправити на перевірку (CI на тегу vX.Y.Z, MK 2026-12-01: «чтобы в хром автоматом грузилось»).
 * API V2: https://developer.chrome.com/docs/webstore/using-api — upload → (fetchStatus, поки IN_PROGRESS) → publish.
 * Вхід — сервісний акаунт Google (https://developer.chrome.com/docs/webstore/service-accounts): JSON-ключ → JWT → токен,
 * без залежностей (node:crypto).
 *
 * Змінні середовища:
 *   CWS_SA_KEY        — JSON-ключ сервісного акаунта (весь файл, секрет репо)
 *   CWS_PUBLISHER_ID  — ID видавця (Developer Dashboard → Publisher → Settings)
 *   CWS_ITEM_ID       — ID розширення (за замовчуванням — Hikka Plus)
 * Аргумент: шлях до …-chrome.zip.
 *
 * Версія вже на перевірці / не можна відправити зараз — попередження, не помилка (реліз і AMO вже пройшли).
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const ITEM = (process.env.CWS_ITEM_ID || 'amddioopgpkbdmelpfjjbemgcdbbgmic').trim();
const PUB = (process.env.CWS_PUBLISHER_ID || '').trim();
const RAW = process.env.CWS_SA_KEY || '';
const ZIP = process.argv[2];
const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const API = `https://chromewebstore.googleapis.com/v2/publishers/${PUB}/items/${ITEM}`;
const UPLOAD = `https://chromewebstore.googleapis.com/upload/v2/publishers/${PUB}/items/${ITEM}:upload`;

const die = (msg) => {
  console.error(msg);
  process.exit(1);
};
const warn = (msg) => {
  console.log(`::warning::${msg}`);
  process.exit(0);
};

process.on('unhandledRejection', (e) => die(`Chrome Web Store: ${e?.cause?.code || e?.message || e}`));

if (!ZIP) die('Вкажіть шлях до chrome.zip');
if (!PUB) die('Немає CWS_PUBLISHER_ID (Developer Dashboard → Publisher → Settings)');
let key;
try {
  key = JSON.parse(RAW);
} catch {
  die('CWS_SA_KEY — не JSON. Вставте в секрет увесь файл ключа сервісного акаунта.');
}
if (!key.client_email || !key.private_key) die('У CWS_SA_KEY немає client_email / private_key');

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

async function token() {
  const now = Math.floor(Date.now() / 1000);
  const aud = key.token_uri || 'https://oauth2.googleapis.com/token';
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const body = b64({ iss: key.client_email, scope: SCOPE, aud, iat: now, exp: now + 3600 });
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key.private_key).toString('base64url');
  const res = await fetch(aud, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${head}.${body}.${sig}`,
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) die(`Токен Google: ${res.status} ${JSON.stringify(j)}`);
  return j.access_token;
}

async function call(url, auth, init = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${auth}`, ...(init.headers || {}) } });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* не JSON */
  }
  return { ok: res.ok, status: res.status, json, text };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// «Вже на перевірці» тощо — не валимо крок, лише попереджаємо.
const BUSY = /pending|in review|under review|review in progress|ITEM_NOT_UPDATABLE|not updatable/i;

const auth = await token();
console.log(`Chrome Web Store: ${ITEM}, видавець ${PUB}`);

const up = await call(UPLOAD, auth, {
  method: 'POST',
  body: readFileSync(ZIP),
  headers: { 'Content-Type': 'application/zip' },
});
console.log(`upload: ${up.status} ${up.text}`);
if (!up.ok) {
  if (BUSY.test(up.text))
    warn(
      `CWS не прийняв новий пакет — попередня версія ще на перевірці. Завантажте ${ZIP} пізніше вручну або перезапустіть цей крок.`,
    );
  die('Завантаження в Chrome Web Store не вдалося');
}
let state = up.json.uploadState;
for (let i = 0; state === 'IN_PROGRESS' && i < 24; i++) {
  await sleep(5000);
  const st = await call(`${API}:fetchStatus`, auth);
  state = st.json.lastAsyncUploadState ?? st.json.uploadState ?? state;
  console.log(`fetchStatus: ${st.status} ${state}`);
}
if (state && state !== 'SUCCEEDED') die(`Пакет не прийнято: ${state}`);

const pub = await call(`${API}:publish`, auth, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{}',
});
console.log(`publish: ${pub.status} ${pub.text}`);
if (!pub.ok) {
  if (BUSY.test(pub.text))
    warn(
      'Пакет завантажено, але відправити на перевірку зараз не можна (попередня версія ще на перевірці) — натисніть «Submit for review» в Developer Dashboard пізніше.',
    );
  // Що бачить сам магазин (стан чернетки й опублікованої версії) — для розбору причини.
  const st = await call(`${API}:fetchStatus`, auth).catch(() => null);
  if (st) console.log(`fetchStatus: ${st.status} ${st.text}`);
  if (/INVALID_ITEM_METADATA/.test(pub.text))
    // 0.7.4 (2026-12-01): API відмовив, а кнопка в Dashboard відправила без жодних зауважень — тож лише попередження.
    warn(
      `Пакет ${process.env.GITHUB_REF_NAME || ''} завантажено в чернетку, але API не відправив на перевірку (INVALID_ITEM_METADATA) — натисніть «Submit for review» у Developer Dashboard.`,
    );
  die('Відправка на перевірку не вдалася');
}
console.log('Відправлено на перевірку Chrome Web Store — опублікується після схвалення.');
