/**
 * «Українською» на сторінці аніме: хто озвучив чи субтитрував, статус, скільки серій і де дивитись — з каталогу
 * VOC-ALL (src/voc/voc.ts). Вигляд — як «Посилання» самої Hikka: рядки-посилання, перші SHOWN, решта за «Показати ще».
 * Рядок: назва; статус і серії значками (мікрофон — озвучка, CC — субтитри; повністю — у підказці й для читачів екрана);
 * де дивитись — третім рядком (у вузькій правій колонці все в один сірий рядок не вміщалось).
 * Роздачі Толоки — окремим посиланням праворуч у рядку (посилання в посиланні HTML не дозволяє) з назвою роздачі
 * («BDRip 1080p»), кілька — меню; вимикаються в налаштуваннях (WatchPrefs.vocTl). Місце блоку — content/index.tsx.
 * Тайтлу в каталозі немає або блок вимкнено — нічого не показуємо.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ChipMenu, Header, cx } from '../ui/kit';
import { IconCaptions, IconDown, IconExternal, IconMic } from '../ui/icons';
import { animePageStore } from '../watch/watch-root';
import { useWatchPrefs } from '../watch/watch-store';
import { fetchHikkaAnime } from '../watch/hikka-anime';
import { getVocTitle, vocAnimeUrl, vocReleaseUrl, type VocRelease, type VocTitle, type VocTorrent } from './voc';

/** Скільки релізів видно одразу (як у «Посилання» Hikka — 3). */
const SHOWN = 3;

/** Порядок статусів: спершу те, що йде зараз, потім готове, наприкінці — покинуте. */
const STATUS_RANK: Record<string, number> = {
  'В процесі': 0,
  Анонс: 1,
  'На перевірку': 2,
  Завершено: 3,
  Субтитровано: 4,
  Відкладено: 5,
  Закинуто: 6,
  Втрачено: 7,
};
const statusTone = (s: string) =>
  s === 'В процесі' || s === 'Анонс'
    ? 'progress'
    : s === 'Завершено' || s === 'Субтитровано'
      ? 'done'
      : s === 'Закинуто' || s === 'Втрачено'
        ? 'dropped'
        : 'other';

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

/** «7» → «7/12», якщо Hikka знає кількість серій; «13 + 1» чи більше, ніж знає Hikka, — як є. */
/** «2/12» → 12, «5» → 5: для відмінка «серія/серії/серій» у підказці. */
const lastNum = (v: string) => Number(v.split('/').pop()) || 0;
const epsOf = (v: string, total: number | null) => (total && /^\d+$/.test(v) && +v <= total ? `${v}/${total}` : v);

const dateFmt = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'short', year: 'numeric' });
const dayOf = (s: string) => {
  const d = new Date(s.length === 10 ? `${s}T12:00:00` : s);
  return Number.isNaN(d.getTime()) ? null : dateFmt.format(d);
};

export function VocBlock() {
  const slug = useSyncExternalStore(animePageStore.subscribe, animePageStore.get);
  const [prefs] = useWatchPrefs();
  if (!slug || prefs.voc === false) return null;
  return <VocTitleBlock key={slug} slug={slug} torrents={prefs.vocTl !== false} />;
}

function VocTitleBlock({ slug, torrents }: { slug: string; torrents: boolean }) {
  const [data, setData] = useState<VocTitle | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let off = false;
    getVocTitle(slug).then(
      (d) => !off && setData(d),
      () => {},
    );
    fetchHikkaAnime(slug).then(
      (a) => !off && setTotal(a.episodes_total || null),
      () => {},
    );
    return () => {
      off = true;
    };
  }, [slug]);

  const rels = useMemo(
    () =>
      [...(data?.releases ?? [])].sort(
        (a, b) =>
          (STATUS_RANK[a.status] ?? 5) - (STATUS_RANK[b.status] ?? 5) ||
          (b.updated ?? '').localeCompare(a.updated ?? '') ||
          b.id - a.id,
      ),
    [data],
  );
  if (!data || !rels.length) return null;
  const at = dayOf(data.at);
  const rest = rels.length - SHOWN;

  return (
    <section className="hp-section hp-voc">
      <Header title="Українською" count={rels.length}>
        <a
          className="hp-voc__src"
          href={vocAnimeUrl(data.id)}
          target="_blank"
          rel="noreferrer noopener"
          title={`Каталог українського фандабу VOC-ALL${at ? ` · оновлено ${at}` : ''}`}
        >
          VOC-ALL
          <IconExternal />
        </a>
      </Header>
      <div className="hp-card hp-voc__card">
        <div className="hp-voc__list">
          {(open ? rels : rels.slice(0, SHOWN)).map((r) => (
            <VocRow key={r.id} r={r} total={total} torrents={torrents} />
          ))}
          {rest > 0 && (
            <button type="button" className="hp-voc__more" aria-expanded={open} onClick={() => setOpen(!open)}>
              <IconDown className={cx('hp-icon', open && 'hp-voc__chev--up')} />
              {open ? 'Згорнути' : `Показати ще ${rest}`}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function VocRow({ r, total, torrents }: { r: VocRelease; total: number | null; torrents: boolean }) {
  const tl = torrents ? r.toloka : [];
  // Одна команда — як вона підписана в релізі; кілька — назви з довідника (невідомо, котру з них перейменовано).
  const names = (r.teams.length === 1 && r.shownName) || r.teams.map((t) => t.name).join(' · ');
  const title = r.version ? `${names} (${r.version})` : names;
  const logo = r.teams.find((t) => t.logo)?.logo;
  const tone = statusTone(r.status);
  const eps = [
    r.isDub && r.dub && { k: 'dub', word: 'озвучка', n: epsOf(r.dub, total), Icon: IconMic },
    r.isSub && r.subs && { k: 'sub', word: 'субтитри', n: epsOf(r.subs, total), Icon: IconCaptions },
  ].filter((x) => !!x);
  // Є посилання на Толоку — вона вже окремою кнопкою, у сірому рядку не повторюємо.
  const where = tl.length
    ? r.where.filter((w) => w !== 'Толока')
    : r.where.map((w) => (w === 'Толока' && r.torrents && r.torrents > 1 ? `Толока ×${r.torrents}` : w));
  const upd = r.updated && dayOf(r.updated);
  const tip = [
    title,
    r.voices && `${r.voices} ${plural(r.voices, 'голос', 'голоси', 'голосів')}`,
    upd && `оновлено ${upd}`,
  ].filter(Boolean);
  return (
    <div className="hp-voc__row">
      <a
        className="hp-voc__main"
        href={vocReleaseUrl(r.id)}
        target="_blank"
        rel="noreferrer noopener"
        title={`${tip.join(' · ')} — реліз у каталозі VOC-ALL`}
      >
        <span className="hp-voc__logo" aria-hidden="true">
          {logo ? (
            <img src={logo} alt="" loading="lazy" referrerPolicy="no-referrer" />
          ) : (
            names.slice(0, 1).toUpperCase()
          )}
        </span>
        <span className="hp-voc__text">
          <span className="hp-voc__name">{title}</span>
          <span className="hp-voc__sub">
            <span className={cx('hp-voc__status', `hp-voc__status--${tone}`)}>{r.status}</span>
            {eps.map(({ k, word, n, Icon }) => (
              <span
                key={k}
                className="hp-voc__eps"
                title={`${word}: ${n} ${plural(lastNum(n), 'серія', 'серії', 'серій')}`}
              >
                <Icon className="hp-icon" />
                <span className="hp-voc__hide">{word} </span>
                {n}
              </span>
            ))}
          </span>
          {where.length > 0 && <span className="hp-voc__where">{where.join(' · ')}</span>}
        </span>
        <IconExternal className="hp-icon hp-voc__ext" />
      </a>
      <TolokaLinks links={tl} />
    </div>
  );
}

const openTab = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

function TolokaLinks({ links }: { links: VocTorrent[] }) {
  if (!links.length) return null;
  if (links.length === 1) {
    const [t] = links as [VocTorrent];
    return (
      <a
        className="hp-chip hp-voc__tl"
        href={t.url}
        target="_blank"
        rel="noreferrer noopener"
        title={t.label ? `Роздача на Толоці: ${t.label}` : 'Роздача на Толоці'}
      >
        Толока
        {t.label && <span className="hp-voc__q">{t.label}</span>}
      </a>
    );
  }
  return (
    <span className="hp-voc__tl hp-voc__tl--menu">
      <ChipMenu
        label={`Толока ×${links.length}`}
        title="Роздачі на Толоці"
        items={links.map((t, i) => ({
          value: t.url,
          label: t.label ?? `Роздача ${i + 1}`,
          hint: new URL(t.url).pathname.replace(/^\//, ''),
          title: t.url,
        }))}
        onPick={openTab}
      />
    </span>
  );
}
