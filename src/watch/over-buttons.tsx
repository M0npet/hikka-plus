/*
 * Кнопки поверх плеєра: «Пропустити» OP/ED, «Наступна серія» з відліком, «Наступний сезон» / «Далі з «Дивлюсь»».
 * Стиль — як у самого плеєра: Moon / Fenix / Ashdi, інакше Hikka (style.css, .hp-ob). Показ і зникання — у WatchBlock
 * (`<Leaving>` додає клас `hp-watch__over--out`, тому className приходить ззовні).
 */
import type { CSSProperties } from 'react';
import { IconClose, IconFwd, IconSkipFwd } from '../ui/icons';
import { NEXT_COUNTDOWN } from './watch-store';
import type { SkipState } from './over-state';
import type { PlayerKind } from './types';

export type SeasonNow = { slug: string; title: string; soon: boolean; list?: number };

type OverButtonsProps = {
  className: string;
  kind: PlayerKind;
  /** Відстань від низу блоку до верху панелі плеєра (px); null — ще невідомо, місце з CSS. */
  uiB: number | null;
  /** «Пропустити» — лише коли плеєр не показує свою кнопку. */
  skip: SkipState | null;
  afterEd: (end: number) => boolean;
  onSkip: (s: SkipState) => void;
  season: SeasonNow | null;
  onSeason: (slug: string) => void;
  /** «Наступна серія»: left — секунд до перемикання (null — без відліку). */
  next: { left: number | null } | null;
  nextTitle?: string;
  nextEp: number;
  onNext: () => void;
  onDismiss: () => void;
};

export function OverButtons(p: OverButtonsProps) {
  const { skip, season, next } = p;
  return (
    // «Наступний сезон» Fenix сам не показує — малюємо й поверх його міток; Fenix — своє місце з CSS.
    <div
      className={p.className}
      style={p.uiB != null && p.kind !== 'fenix' ? ({ '--hp-over-b': `${p.uiB}px` } as CSSProperties) : undefined}
    >
      {skip && (
        <button type="button" className="hp-ob" title="Клавіша S у плеєрі" onClick={() => p.onSkip(skip)}>
          <IconFwd />
          <span>
            {skip.kind === 'op'
              ? 'Пропустити опенінг'
              : p.afterEd(skip.seg.e)
                ? 'Сцена після титрів'
                : 'Пропустити ендинг'}
          </span>
          <kbd className="hp-ob__key">S</kbd>
        </button>
      )}
      {season && (
        <button
          type="button"
          className="hp-ob hp-ob--primary"
          title={`${season.list ? 'Далі з «Дивлюсь»' : season.soon ? 'Анонс' : 'Наступний сезон'}: ${season.title} (клавіша N у плеєрі)`}
          onClick={() => p.onSeason(season.slug)}
        >
          <IconSkipFwd />
          <span className="hp-ob__text">
            {season.list ? 'Далі з «Дивлюсь»' : 'Наступний сезон'}
            <span className="hp-ob__sub">
              {season.list
                ? `${season.title} · Серія ${season.list}`
                : season.soon
                  ? `Анонс · ${season.title}`
                  : season.title}
            </span>
          </span>
          <kbd className="hp-ob__key">N</kbd>
        </button>
      )}
      {next && (
        <span className="hp-ob__group">
          <button
            type="button"
            className="hp-ob hp-ob--primary"
            title={p.nextTitle ? `Серія ${p.nextEp}: ${p.nextTitle} (клавіша N у плеєрі)` : 'Клавіша N у плеєрі'}
            style={
              next.left !== null
                ? ({ '--hp-ob-p': `${(1 - next.left / NEXT_COUNTDOWN) * 100}%` } as CSSProperties)
                : undefined
            }
            onClick={p.onNext}
          >
            <IconSkipFwd />
            <span className="hp-ob__text">
              Наступна серія
              {p.nextTitle ? <span className="hp-ob__sub">{p.nextTitle}</span> : null}
            </span>
            {next.left !== null ? (
              <span className="hp-ob__count">{Math.ceil(next.left)}</span>
            ) : (
              <kbd className="hp-ob__key">N</kbd>
            )}
            {next.left !== null && <span className="hp-ob__bar" aria-hidden="true" />}
          </button>
          {next.left !== null && (
            <button
              type="button"
              className="hp-ob hp-ob--icon"
              aria-label="Не перемикати"
              title="Не перемикати — дивитися до кінця"
              onClick={p.onDismiss}
            >
              <IconClose />
            </button>
          )}
        </span>
      )}
    </div>
  );
}
