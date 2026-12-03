/**
 * Блок «Українською» на сторінці аніме: хто озвучив чи субтитрував, статус, скільки серій і де дивитись —
 * з каталогу VOC-ALL (src/voc/voc.ts). Тайтлу в каталозі немає або блок вимкнено — нічого не показуємо.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Header, btn, cx } from '../ui/kit';
import { IconExternal } from '../ui/icons';
import { animePageStore } from '../watch/watch-root';
import { useWatchPrefs } from '../watch/watch-store';
import { fetchHikkaAnime } from '../watch/hikka-anime';
import { getVocTitle, vocAnimeUrl, vocReleaseUrl, type VocRelease, type VocTitle } from './voc';

/** Скільки релізів видно одразу (решта — за кнопкою). */
const SHOWN = 4;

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
const eps = (v: string, total: number | null) => (total && /^\d+$/.test(v) && +v <= total ? `${v}/${total}` : v);

const dateFmt = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'short', year: 'numeric' });
const dayOf = (s: string) => {
  const d = new Date(s.length === 10 ? `${s}T12:00:00` : s);
  return Number.isNaN(d.getTime()) ? null : dateFmt.format(d);
};

export function VocBlock() {
  const slug = useSyncExternalStore(animePageStore.subscribe, animePageStore.get);
  const [prefs] = useWatchPrefs();
  if (!slug || prefs.voc === false) return null;
  return <VocTitleBlock key={slug} slug={slug} />;
}

function VocTitleBlock({ slug }: { slug: string }) {
  const [data, setData] = useState<VocTitle | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [all, setAll] = useState(false);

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
  const shown = all ? rels : rels.slice(0, SHOWN);
  const at = dayOf(data.at);

  return (
    <section className="hp-section hp-voc">
      <Header title="Українською" count={rels.length}>
        <a
          className={btn('ghost', 'sm')}
          href={vocAnimeUrl(data.id)}
          target="_blank"
          rel="noreferrer noopener"
          title="Тайтл у каталозі VOC-ALL"
        >
          VOC-ALL
          <IconExternal />
        </a>
      </Header>
      <div className="hp-card hp-voc__card">
        <ul className="hp-voc__list">
          {shown.map((r) => (
            <VocRow key={r.id} r={r} total={total} />
          ))}
        </ul>
        {rels.length > SHOWN && (
          <button type="button" className={btn('secondary', 'sm', false, 'hp-voc__more')} onClick={() => setAll(!all)}>
            {all ? 'Згорнути' : `Показати всі (${rels.length})`}
          </button>
        )}
        <p className="hp-xs hp-muted hp-voc__src">
          Дані: каталог українського фандабу{' '}
          <a href={vocAnimeUrl(data.id)} target="_blank" rel="noreferrer noopener">
            VOC-ALL
          </a>
          {at && `, оновлено ${at}`}
        </p>
      </div>
    </section>
  );
}

function VocRow({ r, total }: { r: VocRelease; total: number | null }) {
  const names = r.teams.map((t) => t.name).join(' · ');
  const meta = [
    r.isDub && r.dub && `Озвучення: ${eps(r.dub, total)} сер.`,
    r.isSub && r.subs && `Субтитри: ${eps(r.subs, total)} сер.`,
    r.voices ? `${r.voices} ${plural(r.voices, 'голос', 'голоси', 'голосів')}` : null,
    r.updated && dayOf(r.updated) && `оновлено ${dayOf(r.updated)}`,
  ].filter(Boolean);
  return (
    <li className="hp-voc__row">
      <div className="hp-voc__top">
        <span className="hp-voc__logos" aria-hidden="true">
          {r.teams.slice(0, 3).map((t) =>
            t.logo ? (
              <img key={t.name} src={t.logo} alt="" loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <span key={t.name} className="hp-voc__initial">
                {t.name.slice(0, 1).toUpperCase()}
              </span>
            ),
          )}
        </span>
        <a
          className="hp-voc__name hp-ellipsis"
          href={vocReleaseUrl(r.id)}
          target="_blank"
          rel="noreferrer noopener"
          title={`${names} — реліз у каталозі VOC-ALL`}
        >
          {names}
        </a>
        <span className={cx('hp-voc__status', `hp-voc__status--${statusTone(r.status)}`)}>{r.status}</span>
      </div>
      {meta.length > 0 && <div className="hp-xs hp-muted hp-voc__meta">{meta.join(' · ')}</div>}
      {r.where.length > 0 && (
        <div className="hp-voc__where">
          {r.where.map((w) => {
            const href = w === 'FEX' ? r.fex : w === 'Сайт' || (!!r.site && siteOf(r.site, w)) ? r.site : undefined;
            const label = w === 'Толока' && r.torrents && r.torrents > 1 ? `Толока ×${r.torrents}` : w;
            return href ? (
              <a
                key={w}
                className="hp-voc__place hp-voc__place--link"
                href={href}
                target="_blank"
                rel="noreferrer noopener"
              >
                {label}
                <IconExternal />
              </a>
            ) : (
              <span key={w} className="hp-voc__place">
                {label}
              </span>
            );
          })}
          {r.site && !r.where.some((w) => w === 'Сайт' || siteOf(r.site!, w)) && (
            <a className="hp-voc__place hp-voc__place--link" href={r.site} target="_blank" rel="noreferrer noopener">
              Сайт
              <IconExternal />
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** Місце «UFDUB» / «Amanogawa» / «Bamboo»… — це той самий сайт, що в посиланні `site` (порівнюємо з доменом). */
function siteOf(site: string, place: string): boolean {
  try {
    const host = new URL(site).host.replace(/^www\./, '').toLowerCase();
    const p = place.toLowerCase().replace(/\s+/g, '');
    return p.length >= 3 && host.includes(p);
  } catch {
    return false;
  }
}
