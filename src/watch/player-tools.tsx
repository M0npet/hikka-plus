/*
 * Вміст скляних панелей поверх плеєра (оболонка — ToolsPanel).
 * Ліворуч угорі: «◀ Серія N / M ▶», озвучка і плеєр — щоб у повному екрані можна було гортати серії й міняти озвучку.
 * Праворуч угорі: «Мітки», ⚙, «Вимкнути світло», «Ширше», розмір плеєра, повний екран.
 */
import { Button, cx } from '../ui/kit';
import {
  IconBulb,
  IconExpand,
  IconHeart,
  IconLeft,
  IconMoveBack,
  IconMoveH,
  IconMoveV,
  IconRight,
  IconScan,
  IconShrink,
  IconTv,
} from '../ui/icons';
import type { EpKinds } from './fillers';
import { EpisodeMenu } from './episode-menu';
import { MarksTool } from './marks-tool';
import type { usePlayerSize } from './player-size';
import { SettingsTool } from './settings-tool';
import { NotifyTool, type NotifySubject } from './notify-tool';
import { Avatar, Picker, TeamLine } from './team-picker';
import {
  PLAYER_NAMES,
  SITE_NAMES,
  type EpisodeState,
  type PlayerKind,
  type WatchPlayer,
  type WatchTeam,
} from './types';
import type { WatchPrefs } from './watch-store';
import type { MarksInfo } from './watch-root';

type LeftToolsProps = {
  ep: number;
  count: number;
  episodes: Record<number, EpisodeState>;
  titles?: Record<number, string>;
  kinds?: EpKinds;
  teamHas: (n: number) => boolean;
  onEp: (n: number) => void;
  onEpOpen: (on: boolean) => void;
  canUnwatch?: (ep: number) => boolean;
  onMark?: (ep: number) => void;
  onUnwatch?: (ep: number) => void;
  teams: WatchTeam[];
  team: WatchTeam;
  players: WatchPlayer[];
  player: WatchPlayer;
  /** У команди кілька плеєрів одного виду — у списку підписуємо сайт. */
  dupKind: (x: WatchPlayer) => boolean;
  favPlayer?: string;
  onFav: (kind: PlayerKind) => void;
  onTeam: (t: WatchTeam) => void;
  /** Клік по плеєру в рядку команди (меню «Озвучка») — одразу ця команда в цьому плеєрі. */
  onTeamPlayer: (t: WatchTeam, x: WatchPlayer) => void;
  onPlayer: (x: WatchPlayer) => void;
  onTeamOpen: (on: boolean) => void;
  onPlayerOpen: (on: boolean) => void;
};

export function LeftTools({
  ep,
  count,
  episodes,
  titles,
  kinds,
  teamHas,
  onEp,
  onEpOpen,
  canUnwatch,
  onMark,
  onUnwatch,
  teams,
  team,
  players,
  player,
  dupKind,
  favPlayer,
  onFav,
  onTeam,
  onTeamPlayer,
  onPlayer,
  onTeamOpen,
  onPlayerOpen,
}: LeftToolsProps) {
  const playerItem = (x: WatchPlayer) => (
    <>
      <span className="hp-grow hp-ellipsis">{x.label || PLAYER_NAMES[x.kind]}</span>
      <span className="hp-option__hint">
        {[x.noAds && 'Без реклами', dupKind(x) && SITE_NAMES[x.site]].filter(Boolean).join(' · ')}
      </span>
      <button
        type="button"
        className={cx('hp-watch__fav', favPlayer === x.kind && 'hp-watch__fav--on')}
        aria-label="Улюблений плеєр"
        aria-pressed={favPlayer === x.kind}
        title="Улюблений плеєр — обирати першим"
        onClick={(e) => {
          e.stopPropagation();
          onFav(x.kind);
        }}
      >
        <IconHeart />
      </button>
    </>
  );
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        icon
        className="hp-watch__tool hp-watch__tool--arrow"
        aria-label="Попередня серія"
        title="Попередня серія"
        disabled={ep <= 1}
        onClick={() => onEp(ep - 1)}
      >
        <IconLeft />
      </Button>
      <EpisodeMenu
        ep={ep}
        count={count}
        episodes={episodes}
        titles={titles}
        kinds={kinds}
        teamHas={teamHas}
        onPick={onEp}
        onOpen={onEpOpen}
        canUnwatch={canUnwatch}
        onMark={onMark}
        onUnwatch={onUnwatch}
      />
      <Button
        variant="ghost"
        size="sm"
        icon
        className="hp-watch__tool hp-watch__tool--arrow"
        aria-label="Наступна серія"
        title="Наступна серія (клавіша N у плеєрі)"
        disabled={ep >= count || !teamHas(ep + 1)}
        onClick={() => onEp(ep + 1)}
      >
        <IconRight />
      </Button>
      {teams.length > 0 && (
        <>
          <span className="hp-watch__toolsep" aria-hidden="true" />
          <Picker
            className="hp-watch__toolteam"
            triggerClass="hp-watch__tool hp-watch__tool--team"
            label="Озвучка"
            items={teams}
            value={team}
            keyOf={(t) => t.id}
            trigger={
              <>
                <Avatar t={team} />
                <span className="hp-ellipsis">{team.name}</span>
              </>
            }
            item={(t, close) => (
              <TeamLine
                t={t}
                full
                cur={t.id === team.id ? player : undefined}
                onPlayer={(x) => {
                  close();
                  onTeamPlayer(t, x);
                }}
              />
            )}
            onOpen={onTeamOpen}
            onPick={onTeam}
          />
        </>
      )}
      {/* Плеєр — на панелі, видно завжди (не ховаємо; у ⚙ його більше немає). */}
      <span className="hp-watch__toolsep" aria-hidden="true" />
      <Picker
        className="hp-watch__toolteam hp-watch__toolplayer"
        triggerClass="hp-watch__tool hp-watch__tool--team"
        label="Плеєр"
        items={players}
        value={player}
        keyOf={(x) => x.id}
        trigger={
          <span className="hp-ellipsis">{player.kind === 'custom' ? player.label : PLAYER_NAMES[player.kind]}</span>
        }
        item={playerItem}
        onOpen={onPlayerOpen}
        onPick={(x) => x.id !== player.id && onPlayer(x)}
      />
    </>
  );
}

type RightToolsProps = {
  kind: PlayerKind;
  /** Мітки поточної серії (кнопка «Мітки» — лише коли є OP або ED). */
  mk: MarksInfo | null;
  ep: number;
  onSeek: (sec: number) => void;
  onMarksOpen: (on: boolean) => void;
  prefs: WatchPrefs;
  onPrefs: (p: Partial<WatchPrefs>) => void;
  onMenu: (on: boolean) => void;
  dark: boolean;
  onDark: () => void;
  size: ReturnType<typeof usePlayerSize>;
  /** Тайтл для підписки на нові серії (кнопка «Сповіщення»); немає — команд ще не знаємо. */
  notify?: NotifySubject | null;
};

export function RightTools({
  kind,
  mk,
  ep,
  onSeek,
  onMarksOpen,
  prefs,
  onPrefs,
  onMenu,
  dark,
  onDark,
  size,
  notify,
}: RightToolsProps) {
  const {
    wide,
    noWide,
    moonWide,
    effWide,
    effSize,
    nextSize,
    sizeLabel,
    cycleSize,
    fitScreen,
    toggleWide,
    full,
    toggleFull,
    canFull,
  } = size;
  return (
    <>
      {mk && (mk.m.op || mk.m.ed) && (
        <MarksTool key={ep} info={mk} onSeek={(sec) => onSeek(sec)} onOpen={onMarksOpen} />
      )}
      {notify && notify.teams.length > 0 && <NotifyTool subject={notify} onOpen={onMenu} />}
      <SettingsTool prefs={prefs} onPrefs={onPrefs} onOpen={onMenu} notify={notify} />
      <Button
        variant="ghost"
        size="sm"
        icon
        className="hp-watch__tool hp-watch__tool--lights"
        aria-pressed={dark}
        aria-label={dark ? 'Увімкнути світло' : 'Вимкнути світло'}
        title={dark ? 'Увімкнути світло' : 'Вимкнути світло — затемнити все навколо плеєра'}
        onClick={onDark}
      >
        <IconBulb />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        icon
        className="hp-watch__tool hp-watch__wide"
        aria-pressed={effWide}
        aria-label={wide ? 'Звичайний розмір' : 'Ширше'}
        title={
          moonWide ? 'Moon завжди ширше: у вузькому блоці його панель блимає' : wide ? 'Звичайний розмір' : 'Ширше'
        }
        disabled={kind === 'moon' && !noWide}
        onClick={() => toggleWide(!wide)}
      >
        <IconTv />
      </Button>
      {effWide && effSize === 'screen' && (
        <Button
          variant="ghost"
          size="sm"
          icon
          className="hp-watch__tool"
          aria-label="Вирівняти плеєр по екрану"
          title="Вирівняти плеєр по екрану"
          onClick={fitScreen}
        >
          <IconScan />
        </Button>
      )}
      {effWide && (
        <Button
          variant="ghost"
          size="sm"
          icon
          className="hp-watch__tool hp-watch__wide"
          aria-label={`Розмір плеєра: ${sizeLabel}`}
          title={`Розмір плеєра: ${sizeLabel}`}
          onClick={cycleSize}
        >
          {nextSize === 'window' ? <IconMoveH /> : nextSize === 'screen' ? <IconMoveV /> : <IconMoveBack />}
        </Button>
      )}
      {canFull && (
        <Button
          variant="ghost"
          size="sm"
          icon
          className="hp-watch__tool"
          aria-label={full ? 'Вийти з повного екрана' : 'На весь екран'}
          title={full ? 'Вийти з повного екрана' : 'На весь екран'}
          onClick={toggleFull}
        >
          {full ? <IconShrink /> : <IconExpand />}
        </Button>
      )}
    </>
  );
}
