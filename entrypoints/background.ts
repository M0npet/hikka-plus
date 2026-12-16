import { browser, defineBackground } from '#imports';
import { customAllowed } from '@/src/core/custom';
import { noteUpdate } from '@/src/core/whats-new';
import { noteInstall, noteStartup } from '@/src/core/data-wipe';
import { isAllowedUrl, XHR_HOSTS } from '@/src/core/hosts';
import { setDirectFetch, type FetchRequest, type FetchResponse } from '@/src/core/net';
import { watchBadge } from '@/src/core/notify';
import type { HikkaRequest } from '@/src/core/hikka-auth';
import { handleHikka } from '@/src/core/hikka-api';
import { hikkaConfigured, hikkaDataOk, tokenItem } from '@/src/core/hikka-auth';
import { onLightsFrame, stopLights, watchLightsConf } from '@/src/lights/engine';
import type { LightsMsg } from '@/src/lights/types';
import type { DubCheckRequest } from '@/src/watch/dub-alerts';
import { checkDubs, startDubAlerts } from '@/src/watch/dub-check';
import type { ChapCheckRequest } from '@/src/features/chapter-alerts';
import { checkChaps, startChapAlerts } from '@/src/features/chapter-check';
import type { VocRequest } from '@/src/voc/voc';
import { vocFor, vocPostersFor } from '@/src/voc/voc-bg';
import { panelsFor, type PanelsRequest } from '@/src/features/reader/guided-bg';

const TIMEOUT_MS = 20_000;
const MAX_FORM = 32_768;

async function handle(msg: FetchRequest): Promise<FetchResponse> {
  // Свої джерела (src/core/custom.ts) — лише сайти зі списку користувача, на які він дав дозвіл.
  const allowed = isAllowedUrl(msg.url) || (await customAllowed(msg.url));
  if (!allowed || (msg.form?.length ?? 0) > MAX_FORM || (msg.json?.length ?? 0) > MAX_FORM) {
    return { ok: false, status: 0, body: '', error: 'URL не в списку дозволених' };
  }
  const url = new URL(msg.url);
  const headers = new Headers({ Accept: 'application/json, text/html, */*' });
  if (XHR_HOSTS.has(url.host)) headers.set('X-Requested-With', 'XMLHttpRequest');
  const post = msg.method === 'POST';
  if (post)
    headers.set(
      'Content-Type',
      msg.json !== undefined ? 'application/json' : 'application/x-www-form-urlencoded;charset=UTF-8',
    );

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: post ? 'POST' : 'GET',
      body: post ? (msg.json ?? msg.form ?? '') : undefined,
      headers,
      credentials: 'omit',
      signal: ctrl.signal,
    });
    return { ok: res.ok, status: res.status, body: await res.text(), retryAfter: res.headers.get('retry-after') };
  } catch (e) {
    return { ok: false, status: 0, body: '', error: String(e) };
  } finally {
    clearTimeout(timer);
  }
}

/** Відбитки кадрів для міток OP/ED (0.5.19–0.5.23, прибрано в 0.6.0) — прибрати зі сховища, щоб не лежали мертвим вантажем. */
async function dropOldFingerprints() {
  try {
    const all = await browser.storage.local.get(null);
    const old = Object.keys(all).filter((k) => k.startsWith('hp:fp:') || k === 'hp:fpIndex');
    if (old.length) await browser.storage.local.remove(old);
  } catch {
    /* немає доступу до сховища — не страшно */
  }
}

/**
 * Вийти з Hikka, якщо згоду на передачу даних забрали (about:addons → Дозволи), її немає після оновлення з 0.6.0
 * або збірка без клієнта Hikka (вхід вимкнено — токен зі старої версії не тримаємо, щоб не було напівробочого стану).
 */
async function dropTokenWithoutConsent() {
  if ((!hikkaConfigured() || !(await hikkaDataOk())) && (await tokenItem.getValue())) await tokenItem.setValue(null);
}

export default defineBackground(() => {
  // Лише при встановленні/оновленні: get(null) читає ВСЕ сховище (обкладинки, прогрес, розклад), а фон у Chrome MV3
  // засинає за ~30 с і прокидається на кожне повідомлення — раніше це читання було на кожному пробудженні.
  browser.runtime.onInstalled.addListener((d) => {
    void dropOldFingerprints();
    // «Що нового» — з якої версії оновились (src/core/whats-new.ts).
    void noteUpdate(d.reason, d.previousVersion, browser.runtime.getManifest().version);
    // Номер сеансу + порада для браузерів, що чистять дані при закритті (src/core/data-wipe.ts).
    void noteInstall();
  });
  browser.runtime.onStartup.addListener(() => void noteStartup());
  void dropTokenWithoutConsent();
  browser.permissions.onRemoved.addListener(() => void dropTokenWithoutConsent());
  watchLightsConf();
  // Джерела читання з фону (нові розділи) — запити напряму через handle(), той самий allowlist.
  setDirectFetch(handle);
  watchBadge();
  startDubAlerts();
  startChapAlerts();
  browser.runtime.onMessage.addListener((raw, sender, sendResponse) => {
    // «Перевірити зараз» — лише зі сторінок самого розширення (налаштування).
    const check = (raw as DubCheckRequest | ChapCheckRequest)?.type;
    if (check === 'hp-dubs' || check === 'hp-chaps') {
      if (sender.id !== browser.runtime.id || !sender.url?.startsWith(browser.runtime.getURL('/'))) return;
      (check === 'hp-dubs' ? checkDubs(true) : checkChaps(true)).then(sendResponse);
      return true;
    }
    // Плашка «Що нового» на hikka.io → «Усі зміни»: «Головна» налаштувань (content script сам її не відкриє).
    if ((raw as { type?: string })?.type === 'hp-whats-new') {
      if (sender.id === browser.runtime.id)
        void browser.tabs.create({ url: browser.runtime.getURL('/options.html#home') });
      return;
    }
    // Наша кнопка сповіщень на hikka.io → «Налаштування сповіщень» (лише відомі розділи).
    const opt = raw as { type?: string; section?: string };
    if (opt?.type === 'hp-options' && (opt.section === 'player' || opt.section === 'reader')) {
      if (sender.id === browser.runtime.id)
        void browser.tabs.create({ url: browser.runtime.getURL(`/options.html#${opt.section}`) });
      return;
    }
    // Читалка → «Камера по панелях» без дозволу на сайт картинок: дозвіл просить лише сторінка налаштувань.
    if ((raw as { type?: string })?.type === 'hp-guided-perm') {
      if (sender.id === browser.runtime.id)
        void browser.tabs.create({ url: browser.runtime.getURL('/options.html#reader') });
      return;
    }
    const msg = raw as FetchRequest | HikkaRequest | LightsMsg | VocRequest | PanelsRequest;
    if (
      msg?.type !== 'hp-fetch' &&
      msg?.type !== 'hp-hikka' &&
      msg?.type !== 'hp-lights' &&
      msg?.type !== 'hp-voc' &&
      msg?.type !== 'hp-voc-posters' &&
      msg?.type !== 'hp-panels'
    )
      return;
    // Приймаємо запити лише від нашого content script на hikka.io.
    const from = sender.url ? new URL(sender.url).host : '';
    const trusted = sender.id === browser.runtime.id && /(^|\.)hikka\.io$/.test(from);
    // Підсвітка пристроїв: кадр або stop, відповіді немає.
    if (msg.type === 'hp-lights') {
      if (trusted) void (msg.stop ? stopLights() : msg.frame && onLightsFrame(msg.frame));
      return;
    }
    if (!trusted) {
      sendResponse({ ok: false, status: 0, body: '', error: 'Заборонене джерело' });
      return;
    }
    // Релізи тайтлу з каталогу VOC-ALL (src/voc/voc-bg.ts); недоступний файл — просто null.
    if (msg.type === 'hp-voc') vocFor(msg.slug).then(sendResponse, () => sendResponse(null));
    // Постери тайтлів з того самого файлу (src/cards/covers.ts).
    else if (msg.type === 'hp-voc-posters') vocPostersFor(msg.slugs).then(sendResponse, () => sendResponse(null));
    else if (msg.type === 'hp-hikka') handleHikka(msg).then(sendResponse);
    // «Камера по панелях» (src/features/reader/guided-bg.ts): панелі сторінки манґи.
    else if (msg.type === 'hp-panels') panelsFor(msg).then(sendResponse, () => sendResponse({ p: null }));
    else handle(msg).then(sendResponse);
    return true; // відповідь асинхронна
  });
});
