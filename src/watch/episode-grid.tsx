/*
 * Під плеєром блоку «Перегляд»: рядок «◀ Серія N з M ▶» з відміткою й лічильником Hikka і сітка серій діапазонами по 50
 * (з глазком «переглянуто» в кожній клітинці та легендою типів серій).
 */
import { useEffect, useState } from 'react';
import { Button, ChipTabs, btn, cx } from '../ui/kit';
import { IconEye, IconEyeOff, IconLeft, IconRight } from '../ui/icons';
import { EP_KIND_INFO, type EpKinds } from './fillers';
import { PLAYER_NAMES, type EpisodeState, type WatchPlayer } from './types';
import { epHint, epType } from './episode-menu';

const RANGE = 50;

const LOCKED_HINT = 'Зарахована в списку Hikka. Щоб зняти — «−» у віджеті Hikka або «Відмічати в Hikka».';

export type HikkaLine =
  { kind: 'count'; n: number } | { kind: 'connect'; onClick: () => void } | { kind: 'error'; message: string } | null;

type Props = {
  ep: number;
  count: number;
  /** Серій за Hikka — для лічильника «Hikka: N / total». */
  total?: number;
  episodes: Record<number, EpisodeState>;
  titles?: Record<number, string>;
  kinds?: EpKinds;
  hikka?: HikkaLine;
  /** Серія є хоч в одному плеєрі команди. */
  teamHas: (n: number) => boolean;
  /** Серія є в поточному плеєрі. */
  has: (n: number) => boolean;
  playerFor: (n: number) => WatchPlayer | undefined;
  onPick: (n: number) => void;
  canUnwatch?: (ep: number) => boolean;
  onUnwatch?: (ep: number) => void;
  onMark?: (ep: number) => void;
};

/** Рядок «Серія N з M» під плеєром. */
export function EpisodeNav(p: Props) {
  const { ep, count } = p;
  const st = p.episodes[ep];
  const h = p.hikka;
  return (
    <div className="hp-watch__nav">
      <Button
        variant="secondary"
        size="md"
        icon
        aria-label="Попередня серія"
        disabled={ep <= 1}
        onClick={() => p.onPick(ep - 1)}
      >
        <IconLeft />
      </Button>
      <div className="hp-watch__epname">
        <span>
          Серія {ep}
          <span className="hp-header__count"> з {count}</span>
        </span>
        {p.titles?.[ep] ? (
          <span className="hp-watch__eptitle" title={p.titles[ep]}>
            {p.titles[ep]}
          </span>
        ) : null}
        <span className="hp-watch__hint">
          {st?.watched ? (
            <>
              <IconEye /> Переглянуто
              {p.canUnwatch?.(ep) ? (
                <Button
                  variant="ghost"
                  size="xs"
                  className="hp-watch__undo"
                  title={`Зняти відмітку з серії ${ep}`}
                  onClick={() => p.onUnwatch?.(ep)}
                >
                  Скасувати
                </Button>
              ) : (
                <span title={LOCKED_HINT}>· у Hikka</span>
              )}
            </>
          ) : null}
        </span>
      </div>
      <Button
        variant="secondary"
        size="md"
        icon
        aria-label="Наступна серія"
        disabled={ep >= count || !p.teamHas(ep + 1)}
        onClick={() => p.onPick(ep + 1)}
      >
        <IconRight />
      </Button>
      {h?.kind === 'count' && (
        <span className="hp-watch__hikka">
          Hikka: {h.n} / {p.total ?? count}
        </span>
      )}
      {h?.kind === 'connect' && (
        <Button
          variant="ghost"
          size="sm"
          className="hp-watch__hikka"
          title="Увійти в Hikka з дозволом на список перегляду"
          onClick={h.onClick}
        >
          Відмічати в Hikka
        </Button>
      )}
      {h?.kind === 'error' && (
        <span className="hp-watch__hikka" title={h.message}>
          Hikka: помилка
        </span>
      )}
    </div>
  );
}

/** Сітка серій: діапазони по RANGE, клітинка — серія + глазок «переглянуто»; внизу — легенда типів серій. */
export function EpisodeGrid(p: Props) {
  const { ep, count } = p;
  const [range, setRange] = useState('0');
  // Діапазон — той, де поточна серія.
  useEffect(() => {
    setRange(String(Math.floor((ep - 1) / RANGE)));
  }, [ep]);
  const ranges = Math.ceil(count / RANGE);
  const from = ranges > 1 ? Number(range) * RANGE + 1 : 1;
  const to = ranges > 1 ? Math.min(count, from + RANGE - 1) : count;
  const kindsHere = (['a', 'x', 'f'] as const).filter((k) => p.kinds && Object.values(p.kinds).includes(k));

  return (
    <div className="hp-col hp-col--tight">
      <div className="hp-watch__epsHead">
        <span className="hp-setrow__label">Епізоди</span>
        {ranges > 1 && (
          <ChipTabs
            label="Діапазон серій"
            value={range}
            onPick={setRange}
            options={Array.from({ length: ranges }, (_, i) => ({
              value: String(i),
              label: `${i * RANGE + 1}–${Math.min(count, (i + 1) * RANGE)}`,
            }))}
          />
        )}
      </div>
      <div className="hp-watch__grid" role="list">
        {Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => {
          const n = from + i;
          const s = p.episodes[n];
          const on = n === ep;
          const seen = !!s?.watched;
          const lockSeen = seen && !p.canUnwatch?.(n);
          return (
            <div key={n} role="listitem" className={cx('hp-watch__cell', seen && 'hp-watch__cell--seen')}>
              <button
                type="button"
                className={cx(
                  btn(on ? 'default' : 'secondary', 'md'),
                  'hp-watch__ep',
                  seen && !on && 'hp-watch__ep--seen',
                )}
                disabled={!p.teamHas(n)}
                aria-current={on || undefined}
                title={epHint(
                  n,
                  p.titles?.[n],
                  !p.teamHas(n)
                    ? 'ще немає в цієї команди'
                    : !p.has(n)
                      ? `у плеєрі ${PLAYER_NAMES[p.playerFor(n)!.kind]}`
                      : seen
                        ? 'переглянуто'
                        : s?.pos
                          ? `${Math.round(s.pos * 100)}%`
                          : '',
                  p.kinds?.[n],
                )}
                onClick={() => p.onPick(n)}
              >
                {n}
                {epType(p.kinds?.[n])}
                {!seen && s?.pos ? <span className="hp-watch__epbar" style={{ width: `${s.pos * 100}%` }} /> : null}
              </button>
              {/* Глазок — окремий перемикач «переглянуто». */}
              {(p.teamHas(n) || seen) && (
                <button
                  type="button"
                  className="hp-watch__eye"
                  aria-pressed={seen}
                  aria-label={seen ? `Зняти відмітку з серії ${n}` : `Позначити серію ${n} переглянутою`}
                  title={
                    lockSeen ? LOCKED_HINT : seen ? `Зняти відмітку з серії ${n}` : `Позначити серію ${n} переглянутою`
                  }
                  disabled={lockSeen}
                  onClick={() => (seen ? p.onUnwatch?.(n) : p.onMark?.(n))}
                >
                  {/* Непереглянута — перекреслене око, переглянута — відкрите. */}
                  {seen ? <IconEye /> : <IconEyeOff />}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {/* Легенда «Типи серій» — лише якщо в тайтлу вони є (як у Mikai). */}
      {kindsHere.length > 0 && (
        <div className="hp-watch__eplegend">
          {kindsHere.map((k) => (
            <span key={k} title={EP_KIND_INFO[k][1]}>
              <span className={`hp-watch__eptype hp-watch__eptype--${k}`} aria-hidden="true" />
              {EP_KIND_INFO[k][0]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
