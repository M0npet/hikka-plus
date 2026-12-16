/*
 * Команди тайтлу так, як їх бачить плеєр, — у вигляді для стеження за новими серіями (dub-alerts.ts `SeenTeam`):
 * скільки серій у кожному з наших плеєрів. Одна команда буває і на Mikai, і на AnimeON — зливаємо за ключем.
 */
import { DUB_PLAYERS, type DubPlayer, type SeenTeam } from './dub-alerts';
import type { WatchTeam } from './types';

const isDubPlayer = (k: string): k is DubPlayer => (DUB_PLAYERS as readonly string[]).includes(k);

/** `ao` — id тайтлу на AnimeON (для команд звідти фон питає AnimeON). */
export function seenTeams(mikai: WatchTeam[], animeon: WatchTeam[], ao?: number): SeenTeam[] {
  const by = new Map<string, SeenTeam>();
  const add = (t: WatchTeam, fromAo: boolean) => {
    const x = by.get(t.id) ?? { key: t.id, tn: t.name, logo: t.avatar, eps: {} };
    if (fromAo && ao) x.ao = ao;
    for (const p of t.players) {
      if (!isDubPlayer(p.kind) || !p.episodes.length) continue;
      x.eps[p.kind] = Math.max(x.eps[p.kind] ?? 0, ...p.episodes);
    }
    by.set(t.id, x);
  };
  mikai.forEach((t) => add(t, false));
  animeon.forEach((t) => add(t, true));
  return [...by.values()].filter((x) => Object.keys(x.eps).length);
}
