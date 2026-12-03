/**
 * «Українською» на сторінці аніме: хто озвучив чи субтитрував, статус, скільки серій і де дивитись — з каталогу
 * VOC-ALL (src/voc/voc.ts). Згорнута смужка (логотипи, скільки релізів і скільки триває), клік — список.
 * Тайтлу в каталозі немає або блок вимкнено — нічого не показуємо.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { cx } from '../ui/kit';
import { IconDown, IconExternal } from '../ui/icons';
import { animePageStore } from '../watch/watch-root';
import { useWatchPrefs } from '../watch/watch-store';
import { fetchHikkaAnime } from '../watch/hikka-anime';
import { getVocTitle, vocAnimeUrl, vocReleaseUrl, type VocRelease, type VocTeam, type VocTitle } from './voc';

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
  const going = rels.filter((r) => statusTone(r.status) === 'progress').length;
  const dubs = rels.filter((r) => r.isDub).length;
  const subs = rels.filter((r) => !r.isDub && r.isSub).length;
  const summary = [
    dubs && `${dubs} ${plural(dubs, 'озвучка', 'озвучки', 'озвучок')}`,
    subs && `${subs} ${plural(subs, 'субтитри', 'субтитри', 'субтитрів')}`,
    going && `${going} в процесі`,
  ].filter(Boolean);
  const logos = rels.flatMap((r) => r.teams).filter((t, i, a) => a.findIndex((x) => x.name === t.name) === i);
  const at = dayOf(data.at);

  return (
    <section className={cx('hp-voc', open && 'hp-voc--open')}>
      <button type="button" className="hp-voc__bar" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Logos teams={logos.slice(0, 5)} />
        <span className="hp-voc__title">Українською</span>
        <span className="hp-voc__sum hp-ellipsis">{summary.join(' · ')}</span>
        <IconDown className="hp-icon hp-voc__chev" />
      </button>
      <div className="hp-voc__drop" inert={!open}>
        <div className="hp-voc__inner">
          <ul className="hp-voc__list">
            {rels.map((r) => (
              <VocRow key={r.id} r={r} total={total} />
            ))}
          </ul>
          <p className="hp-voc__src">
            Дані:{' '}
            <a href={vocAnimeUrl(data.id)} target="_blank" rel="noreferrer noopener">
              каталог VOC-ALL
              <IconExternal />
            </a>
            {at && ` · оновлено ${at}`}
          </p>
        </div>
      </div>
    </section>
  );
}

function Logos({ teams }: { teams: VocTeam[] }) {
  return (
    <span className="hp-voc__logos" aria-hidden="true">
      {teams.map((t) =>
        t.logo ? (
          <img key={t.name} src={t.logo} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span key={t.name} className="hp-voc__initial">
            {t.name.slice(0, 1).toUpperCase()}
          </span>
        ),
      )}
    </span>
  );
}

function VocRow({ r, total }: { r: VocRelease; total: number | null }) {
  const names = r.teams.map((t) => t.name).join(' · ');
  const meta = [
    r.isDub && r.dub && `озвучка ${eps(r.dub, total)}`,
    r.isSub && r.subs && `субтитри ${eps(r.subs, total)}`,
    r.voices ? `${r.voices} ${plural(r.voices, 'голос', 'голоси', 'голосів')}` : null,
  ].filter(Boolean);
  const upd = r.updated && dayOf(r.updated);
  const places = r.where.map((w) => ({
    w,
    href: w === 'FEX' ? r.fex : w === 'Сайт' || (!!r.site && siteOf(r.site, w)) ? r.site : undefined,
    label: w === 'Толока' && r.torrents && r.torrents > 1 ? `Толока ×${r.torrents}` : w,
  }));
  if (r.site && !places.some((p) => p.href === r.site)) places.push({ w: 'Сайт', href: r.site, label: 'Сайт' });
  return (
    <li className="hp-voc__row">
      <Logos teams={r.teams.slice(0, 2)} />
      <div className="hp-voc__body">
        <div className="hp-voc__top">
          <a
            className="hp-voc__name hp-ellipsis"
            href={vocReleaseUrl(r.id)}
            target="_blank"
            rel="noreferrer noopener"
            title={`${names} — реліз у каталозі VOC-ALL${upd ? ` (оновлено ${upd})` : ''}`}
          >
            {names}
          </a>
          <span className={cx('hp-voc__status', `hp-voc__status--${statusTone(r.status)}`)}>{r.status}</span>
        </div>
        <div className="hp-voc__meta">
          {meta.length > 0 && <span>{meta.join(' · ')}</span>}
          {places.map((p) =>
            p.href ? (
              <a
                key={p.w}
                className="hp-voc__place hp-voc__place--link"
                href={p.href}
                target="_blank"
                rel="noreferrer noopener"
              >
                {p.label}
                <IconExternal />
              </a>
            ) : (
              <span key={p.w} className="hp-voc__place">
                {p.label}
              </span>
            ),
          )}
        </div>
      </div>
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
