/**
 * Автопідбір одного джерела з записом прив'язки — спільний для сторінки тайтлу (`title-state.ts`) і передзавантаження
 * з карток каталогу/списків (`src/cards/prefetch.ts`, MK 2026-12-01), щоб обидва шляхи поводились однаково:
 * той самий поріг, «Схоже», «Ні» (`nearNo`), «не знайдено» на 3 дні, 429 — нічого не пишемо.
 */
import type { HikkaTitle } from '../core/hikka';
import { isRateLimit } from '../core/net';
import type { ReadKind } from '../core/page';
import { getBinding, patchBinding, type SourceLink } from '../core/store';
import { takeNearMiss } from '../sources/match';
import type { ReadSource, RemoteTitle } from '../sources/types';

export type BindingT = Awaited<ReturnType<typeof getBinding>>;

export const MISS_TTL = 3 * 24 * 3600 * 1000; // «не знайдено» перевіряємо знову через 3 дні
/** Версія автопідбору: збільшити, коли він став знаходити більше, — старі «не знайдено» перевіряться знову. */
export const MATCH_VERSION = 3;

export function withNear(cur: Record<string, SourceLink> | undefined, id: string, t: RemoteTitle | null) {
  const next = { ...cur };
  if (t) next[id] = { remoteId: t.id, title: t.title, url: t.url, manual: false };
  else delete next[id];
  return next;
}

/** Джерело вже шукали цією версією автопідбору й не знайшли — менше ніж 3 дні тому. */
export const knownMiss = (b: BindingT, id: string) =>
  b.links[id] === null && b.nearV === MATCH_VERSION && Date.now() - (b.misses[id] ?? 0) < MISS_TTL;

export interface AutoBindResult {
  remote: RemoteTitle | null;
  near: RemoteTitle | null;
  /** 429 — сайт просить почекати: це не «не знайдено», прив'язку не писали. */
  limited: boolean;
  /** Запис прив'язки (відкладений на `delay`, щоб склеїти з іншими джерелами). */
  write: Promise<unknown>;
}

export async function autoBind(
  kind: ReadKind,
  slug: string,
  source: ReadSource,
  hikka: HikkaTitle,
  b: BindingT,
  delay = 300,
): Promise<AutoBindResult> {
  let limited = false;
  let remote = await source.autoMatch(hikka).catch((e) => {
    limited = isRateLimit(e);
    return null;
  });
  if (limited) return { remote: null, near: null, limited, write: Promise.resolve() };
  // Користувач відв'язав цей тайтл («Відв'язати», unbindSource) — автопідбір його більше не прив'язує.
  if (remote && remote.id === b.nearNo?.[source.id]) remote = null;
  let near = remote ? null : takeNearMiss(source, hikka);
  if (near && near.id === b.nearNo?.[source.id]) near = null;
  const write = patchBinding(
    kind,
    slug,
    (x) => ({
      ...x,
      links: {
        ...x.links,
        [source.id]: remote
          ? { remoteId: remote.id, title: remote.title, url: remote.url, manual: false, exact: !!remote.exact }
          : null,
      },
      misses: { ...x.misses, [source.id]: remote ? 0 : Date.now() },
      near: withNear(x.near, source.id, near),
      nearV: MATCH_VERSION,
    }),
    { delay },
  );
  return { remote, near, limited, write };
}
