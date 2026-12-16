/*
 * Кнопка «Сповіщення про нові серії» на правій панелі поверх плеєра: підписка тайтлу (dub-alerts.ts) — які
 * команди (озвучки й субтитри окремо, кілька), у яких плеєрах рахувати серії, «Не сповіщати про цей тайтл».
 * Кожна зміна пишеться одразу (`setDubTeams` / `setDubOff`); нова команда починає з відліку — без «нових» серій.
 */
import { useEffect, useRef, useState } from 'react';
import { Button, Check } from '../ui/kit';
import { IconBellPlus } from '../ui/icons';
import {
  DUB_PLAYERS,
  dubOffItem,
  dubsItem,
  getDubPrefs,
  isSubTeam,
  MAX_TEAMS,
  setDubOff,
  setDubTeams,
  type DubKind,
  type DubPlayer,
  type DubTrack,
  type SeenTeam,
} from './dub-alerts';
import { useToolMenu } from './tool-menu';
import { PLAYER_NAMES } from './types';

/** Тайтл для підписки: назва й постер (для пунктів сповіщень) і команди, як їх бачить плеєр (dub-teams.ts). */
export type NotifySubject = { slug: string; name: string; img?: string | null; teams: SeenTeam[] };

/** Стан підписки тайтлу зі сховища (з підпискою на зміни). */
function useSubscription(slug: string): { track?: DubTrack; off: boolean; kind?: DubKind } {
  const [s, setS] = useState<{ track?: DubTrack; off: boolean; kind?: DubKind }>({ off: false });
  useEffect(() => {
    const load = async () => {
      const [m, off, p] = await Promise.all([dubsItem.getValue(), dubOffItem.getValue(), getDubPrefs()]);
      setS({ track: m[slug], off: off.includes(slug), kind: p.kind });
    };
    void load();
    const a = dubsItem.watch(() => void load());
    const b = dubOffItem.watch(() => void load());
    return () => {
      a();
      b();
    };
  }, [slug]);
  return s;
}

const maxEps = (t: SeenTeam, pl: DubPlayer[]) =>
  Math.max(0, ...(pl.length ? pl : DUB_PLAYERS).map((p) => t.eps[p] ?? 0));

/** Вміст підписки: команди, плеєри, «Не сповіщати». Кнопка-дзвіночок (NotifyTool) і на вузькому — меню ⚙. */
export function NotifyPanel({ subject }: { subject: NotifySubject }) {
  const { track, off, kind } = useSubscription(subject.slug);
  const on = Object.keys(track?.teams ?? {});
  const pl = track?.pl ?? [];
  // Плеєри, у яких у тайтлу взагалі є серії, — інших у виборі не показуємо.
  const players = DUB_PLAYERS.filter((p) => subject.teams.some((t) => t.eps[p]));

  const save = (teams: string[], players: DubPlayer[]) =>
    void setDubTeams(subject.slug, {
      name: subject.name,
      img: subject.img,
      teams: subject.teams,
      on: teams,
      pl: players,
    });
  const toggleTeam = (key: string) =>
    save(on.includes(key) ? on.filter((k) => k !== key) : [...on, key].slice(-MAX_TEAMS), pl);
  // Порожній вибір = усі плеєри; зняти останній не даємо (тоді не було б звідки рахувати).
  const cur = pl.length ? pl : players;
  const togglePlayer = (p: DubPlayer) => {
    const next = cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p];
    if (next.length) save(on, next.length === players.length ? [] : next);
  };

  const groups = [
    { title: 'Озвучки', list: subject.teams.filter((t) => !isSubTeam(t.key)), hidden: kind === 'sub' },
    { title: 'Субтитри', list: subject.teams.filter((t) => isSubTeam(t.key)), hidden: kind === 'dub' },
  ].filter((g) => g.list.length);

  return (
    <div className="hp-notify">
      <div className="hp-notify__h">Сповіщати про нові серії</div>
      {off ? (
        <p className="hp-notify__note">Сповіщення про цей тайтл вимкнено.</p>
      ) : (
        <>
          {groups.map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <div className="hp-notify__sub">
                {g.title}
                {g.hidden && <span className="hp-notify__hint"> · вимкнено у «Які серії»</span>}
              </div>
              {g.list.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className="hp-option"
                  role="menuitemcheckbox"
                  aria-checked={on.includes(t.key)}
                  onClick={() => toggleTeam(t.key)}
                >
                  <Check on={on.includes(t.key)} />
                  <span className="hp-grow">{t.tn}</span>
                  <span className="hp-notify__eps">{maxEps(t, pl)} сер.</span>
                </button>
              ))}
            </div>
          ))}
          {track?.auto && <p className="hp-notify__note">Зі списку «Дивлюсь»: команду обрано автоматично.</p>}
          {players.length > 1 && on.length > 0 && (
            <div role="group" aria-label="Плеєри">
              <div className="hp-notify__sub">Плеєри{pl.length ? '' : ' · усі'}</div>
              <div className="hp-notify__players">
                {players.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="hp-chip"
                    role="menuitemcheckbox"
                    aria-checked={cur.includes(p)}
                    onClick={() => togglePlayer(p)}
                  >
                    {PLAYER_NAMES[p]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <div className="hp-notify__sep" />
      <button
        type="button"
        className="hp-option"
        role="menuitemcheckbox"
        aria-checked={off}
        onClick={() => void setDubOff(subject.slug, !off)}
      >
        <Check on={off} />
        <span className="hp-grow">Не сповіщати про цей тайтл</span>
      </button>
    </div>
  );
}

/** Кнопка-дзвіночок на правій панелі плеєра; на вузькому екрані схована — підписка тоді в меню ⚙ (settings-tool.tsx). */
export function NotifyTool({ subject, onOpen }: { subject: NotifySubject; onOpen: (on: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const set = (on: boolean) => {
    setOpen(on);
    onOpen(on);
  };
  useToolMenu(wrap, open, () => set(false));
  const { track, off } = useSubscription(subject.slug);
  const count = Object.keys(track?.teams ?? {}).length;
  const active = count > 0 && !off;
  const label = active
    ? `Сповіщення про нові серії: ${count} ${count === 1 ? 'команда' : 'команди'}`
    : 'Сповіщення про нові серії';
  return (
    <div className="hp-select hp-watch__notifytool" ref={wrap}>
      <Button
        variant="ghost"
        size="sm"
        icon
        className="hp-watch__tool"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-pressed={active}
        data-on={active || undefined}
        onClick={() => set(!open)}
      >
        <IconBellPlus />
      </Button>
      {open && (
        <div className="hp-popover hp-popover--end hp-watch__menu" role="dialog" aria-label="Сповіщення про нові серії">
          <NotifyPanel subject={subject} />
        </div>
      )}
    </div>
  );
}
