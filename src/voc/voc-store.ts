/*
 * Каталог VOC-ALL у фоні — у IndexedDB, запис на тайтл, а не одним ключем у storage.local: файл ~1,5 МБ, а кожен запис
 * у storage.local розсилає старе й нове значення (~3 МБ) у кожну відкриту вкладку hikka.io (storage.onChanged — їх
 * розбирає головний потік сторінки), і фон Chrome, прокинувшись, читав би всі 1,5 МБ заради одного тайтлу. Тут
 * сторінка тайтлу читає лише свій запис, довідник команд — окремим записом.
 *
 * IndexedDB недоступна (рідкісні профілі браузера) — тримаємо каталог у пам'яті фону до його перезапуску.
 */
const DB = 'hp-voc';
const ANIME = 'anime';
const META = 'meta';

export type CatalogMeta = { at?: unknown; teams?: Record<string, unknown> };

let dbp: Promise<IDBDatabase | null> | undefined;
/** Каталог у пам'яті, коли IndexedDB немає. */
let mem: { anime: Record<string, unknown>; meta: CatalogMeta } | null = null;

function db(): Promise<IDBDatabase | null> {
  return (dbp ??= new Promise((res) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(ANIME);
        req.result.createObjectStore(META);
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => res(null);
      req.onblocked = () => res(null);
    } catch {
      res(null);
    }
  }));
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = tx.onabort = () => rej(tx.error);
  });

/** Замінити каталог цілком (раз на добу): старі тайтли, яких у файлі вже немає, — геть. */
export async function putCatalog(anime: Record<string, unknown>, meta: CatalogMeta): Promise<void> {
  const d = await db();
  if (!d) {
    mem = { anime, meta };
    return;
  }
  const tx = d.transaction([ANIME, META], 'readwrite');
  const a = tx.objectStore(ANIME);
  a.clear();
  for (const [slug, v] of Object.entries(anime)) a.put(v, slug);
  tx.objectStore(META).put(meta, 'meta');
  await done(tx);
}

/** Сирі записи тайтлів (лише ті, що є в каталозі). */
export async function getAnime(slugs: string[]): Promise<Record<string, unknown>> {
  const d = await db();
  if (!d) return Object.fromEntries(slugs.filter((s) => mem?.anime[s]).map((s) => [s, mem!.anime[s]]));
  const store = d.transaction(ANIME).objectStore(ANIME);
  const out: Record<string, unknown> = {};
  await Promise.all(
    slugs.map(
      (s) =>
        new Promise<void>((res) => {
          const req = store.get(s);
          req.onsuccess = () => {
            if (req.result !== undefined) out[s] = req.result;
            res();
          };
          req.onerror = () => res();
        }),
    ),
  );
  return out;
}

/** Довідник команд і дата файлу; undefined — каталогу ще немає. */
export async function getMeta(): Promise<CatalogMeta | undefined> {
  const d = await db();
  if (!d) return mem?.meta;
  const req = d.transaction(META).objectStore(META).get('meta');
  return new Promise((res) => {
    req.onsuccess = () => res(req.result as CatalogMeta | undefined);
    req.onerror = () => res(undefined);
  });
}
