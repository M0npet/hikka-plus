import { getJson } from '../core/net';

/** GET api.hikka.io/anime/<slug> — поля, які беруть плеєр і блок «Українською». */
export type HikkaAnime = {
  slug: string;
  title_ua?: string | null;
  title_en?: string | null;
  title_ja?: string | null;
  mal_id: number | null;
  episodes_total: number | null;
  episodes_released: number | null;
  status?: string | null;
  /** Постер (cdn Hikka). */
  image?: string | null;
  external: { url: string; type: string }[] | null;
};

/** Плеєр і блок «Українською» просять той самий тайтл одночасно — один запит на обох, ненадовго. */
const TTL = 10 * 60_000;
const memo = new Map<string, { at: number; p: Promise<HikkaAnime> }>();

export function fetchHikkaAnime(slug: string): Promise<HikkaAnime> {
  const hit = memo.get(slug);
  if (hit && Date.now() - hit.at < TTL) return hit.p;
  const p = getJson<HikkaAnime>(`https://api.hikka.io/anime/${slug}`);
  memo.set(slug, { at: Date.now(), p });
  p.catch(() => memo.delete(slug));
  return p;
}
