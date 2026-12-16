/*
 * Елемент сховища — заміна storage.defineItem з WXT з тим самим API для нашого коду: getValue / setValue /
 * removeValue / watch, `fallback`, версії з міграціями (мета-ключ `<ключ>$` = {v}, як у WXT, — сумісно з уже
 * записаним).
 *
 * Чому свій: WXT, створюючи КОЖЕН елемент, одразу читає його зі сховища (готує `init`, якого в нас немає), а елементи
 * оголошені на рівні модулів — це ~50 читань на кожне завантаження hikka.io й кожне пробудження фону, разом із
 * великими значеннями (постери, новинки), навіть непотрібними на цій сторінці. Тут читаємо лише те, що просять.
 * І одна підписка storage.onChanged на весь контекст (ключ → підписники) замість окремої на кожен watch.
 */
import { browser } from '#imports';

type AreaName = 'local' | 'sync' | 'session';
type Listener = (newValue: unknown, oldValue: unknown) => void;

export interface StorageItem<T> {
  readonly key: string;
  readonly fallback: T;
  getValue(): Promise<T>;
  /** null / undefined — прибрати значення (як у WXT). */
  setValue(value: T | null | undefined): Promise<void>;
  removeValue(): Promise<void>;
  /** Підписка на зміни (і з інших вкладок та фону); повертає відписку. Значення без змін не будять. */
  watch(cb: (newValue: T, oldValue: T) => void): () => void;
}

/** «область:ключ» → підписники. */
const subs = new Map<string, Set<Listener>>();
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  browser.storage.onChanged.addListener((changes, area) => {
    for (const [k, ch] of Object.entries(changes)) {
      const set = subs.get(`${area}:${k}`);
      if (!set?.size || same(ch.newValue, ch.oldValue)) continue;
      for (const cb of [...set]) cb(ch.newValue ?? null, ch.oldValue ?? null);
    }
  });
}

/** Глибока рівність JSON-значень (сховище інших не тримає). */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => same(x, bb[i]));
  }
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export function defineItem<T>(
  key: `${AreaName}:${string}`,
  opts: { fallback: T; version?: number; migrations?: Record<number, (old: any) => unknown> },
): StorageItem<T> {
  const i = key.indexOf(':');
  const areaName = key.slice(0, i) as AreaName;
  const k = key.slice(i + 1);
  const meta = `${k}$`;
  const area = () => browser.storage[areaName];
  const target = opts.version ?? 1;
  const or = (v: unknown) => (v ?? opts.fallback) as T;

  // Міграції — як у WXT, але ліниво: перед першим читанням чи записом цього елемента в цьому контексті.
  let needsVersion = false;
  let migrated: Promise<void> | undefined;
  const migrate = async () => {
    if (!opts.migrations) return;
    const got = await area().get([k, meta]);
    const value = got[k];
    const m = got[meta] as { v?: number } | undefined;
    needsVersion = value == null && m?.v == null;
    const cur = m?.v ?? 1;
    if (value == null || cur >= target) return;
    let v: unknown = value;
    for (let n = cur + 1; n <= target; n++) v = (await opts.migrations[n]?.(v)) ?? v;
    await area().set({ [k]: v, [meta]: { ...m, v: target } });
  };
  const ready = () =>
    (migrated ??= migrate().catch((e) => console.error(`[Hikka Plus] міграція ${key} не вдалася`, e)));

  return {
    key,
    fallback: opts.fallback,
    async getValue() {
      await ready();
      return or((await area().get(k))[k]);
    },
    async setValue(value) {
      await ready();
      if (value == null) return void (await area().remove(k));
      if (!needsVersion) return void (await area().set({ [k]: value }));
      // Перше значення елемента з версією — одразу з міткою версії, щоб міграція його не чіпала.
      needsVersion = false;
      const m = (await area().get(meta))[meta] as object | undefined;
      await area().set({ [k]: value, [meta]: { ...m, v: target } });
    },
    async removeValue() {
      await ready();
      await area().remove(k);
    },
    watch(cb) {
      listen();
      const full = `${areaName}:${k}`;
      let set = subs.get(full);
      if (!set) subs.set(full, (set = new Set()));
      const f: Listener = (n, o) => cb(or(n), or(o));
      set.add(f);
      return () => void set.delete(f);
    },
  };
}
