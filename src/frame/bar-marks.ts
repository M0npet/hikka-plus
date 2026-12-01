/** Риска порогу зарахування й відрізки OP/ED на смужці прокрутки самого плеєра. */
import { AMBIENT_REQ } from '@/src/watch/types';
import { PARENT, ashdiBar } from './shared';

/**
 * На смужці прокрутки самого плеєра (Moon, Ashdi, Fenix): риска порогу зарахування серії і відрізки опенінгу/ендингу,
 * яких плеєр сам не показує (AniSkip). Свої мітки плеєра hikka.io сюди не шле.
 */
export function countMark() {
  const moon = location.hostname.startsWith('moonanime.');
  const fenix = location.hostname === 'fenixplay.xyz';
  const ashdi = location.hostname === 'ashdi.vip';
  if (!moon && !fenix && !ashdi) return;
  let at: number | null = null;
  let segs: [string, number, number][] = [];
  let els: HTMLElement[] = [];
  let bar: HTMLElement | null = null;
  const duration = () => {
    let d = 0;
    for (const v of document.querySelectorAll('video'))
      if (Number.isFinite(v.duration) && v.duration > d) d = v.duration;
    return d;
  };
  const remove = () => {
    for (const e of els) e.remove();
    els = [];
  };
  // Висота й положення доріжки: Ashdi — 4 px НАД низом блоку нульової висоти (його доріжка bottom:0, перевірено 2026-11-26;
  // з -4px відрізки висіли під смужкою); Moon — 5 px по центру; Fenix — уся смужка.
  const track = ashdi
    ? 'bottom:0;height:4px'
    : moon
      ? 'top:50%;height:5px;transform:translateY(-50%)'
      : 'top:0;bottom:0';
  const make = (css: string, title: string) => {
    const e = document.createElement('span');
    e.className = 'hp-count';
    e.title = title;
    e.style.cssText = 'position:absolute;pointer-events:none;border-radius:2px;' + css;
    return e;
  };
  /** Чого чекаємо: 'dur' — тривалості (події відео), 'bar' — смужки, куди прив'язати (зміни DOM), '' — усе на місці. */
  let need: '' | 'dur' | 'bar' = '';
  const place = () => {
    need = '';
    const d = duration();
    const items = [
      ...segs.filter(([, s, e]) => e > s && s < d).map(([k, s, e]) => ({ k, s, e })),
      ...(at != null && at < d ? [{ k: 'count', s: at, e: at }] : []),
    ];
    if (!items.length) return remove();
    if (!(d > 0)) return ((need = 'dur'), remove());
    if (!bar?.isConnected)
      bar = ashdi ? ashdiBar() : document.querySelector<HTMLElement>(moon ? '.plyr__progress' : '.fenix-progress-bar');
    // Некуди прив'язати — не чіпаємо розкладку плеєра, чекаємо, поки плеєр домалює смужку.
    if (!bar || getComputedStyle(bar).position === 'static') return ((need = 'bar'), remove());
    if (els.length !== items.length || els.some((e, i) => e.dataset.k !== items[i]!.k)) {
      remove();
      els = items.map(({ k }) => {
        const e =
          k === 'count'
            ? make(
                'width:3px;background:#ff86c4;box-shadow:0 0 0 1px rgba(0,0,0,.45);z-index:3;' +
                  (ashdi
                    ? 'bottom:-4px;height:12px;transform:translateX(-50%)'
                    : `top:50%;transform:translate(-50%,-50%);height:${moon ? '12px' : 'calc(100% + 6px)'};min-height:8px`),
                'Тут серія зарахується',
              )
            : make(
                `${track};background:rgba(255,134,196,.55);z-index:2`,
                k === 'op' ? 'Опенінг (AniSkip)' : 'Ендинг (AniSkip)',
              );
        e.dataset.k = k;
        return e;
      });
    }
    items.forEach(({ s, e }, i) => {
      const el = els[i]!;
      if (el.parentElement !== bar) bar!.append(el);
      const left = `${((s / d) * 100).toFixed(3)}%`;
      if (el.style.left !== left) el.style.left = left;
      if (e > s) {
        const w = `${(((Math.min(e, d) - s) / d) * 100).toFixed(3)}%`;
        if (el.style.width !== w) el.style.width = w;
      }
    });
  };
  // Без опитування — лише стежимо за плеєром: ставимо мітки на запит hikka.io і коли плеєр
  // щось змінив — тривалість (інша серія/озвучка, реклама скінчилась; медіаподії не спливають — ловимо на document
  // у фазі захоплення) або DOM (перемалював смужку й наші мітки зникли, смужка з'явилась). Зміна DOM — лише дешева
  // перевірка «смужка на місці, мітки на ній»; пошук смужки — не частіше ніж раз на 300 мс.
  let active = false;
  let raf = 0;
  let slow = 0;
  const soon = () => {
    if (!raf) raf = requestAnimationFrame(() => ((raf = 0), place()));
  };
  const onMedia = () => active && soon();
  for (const ev of ['durationchange', 'loadedmetadata', 'emptied'] as const)
    document.addEventListener(ev, onMedia, true);
  const mo = new MutationObserver(() => {
    if (need === 'dur') return;
    if (need === '' && bar?.isConnected && els.every((e) => e.parentElement === bar)) return;
    if (!slow) slow = window.setTimeout(() => ((slow = 0), place()), 300);
  });
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== PARENT) return;
    const d = e.data as { type?: unknown; count?: unknown; segs?: unknown } | null;
    if (!d || d.type !== AMBIENT_REQ || !('count' in d)) return;
    at = typeof d.count === 'number' && d.count > 0 ? d.count : null;
    segs = Array.isArray(d.segs)
      ? d.segs.filter(
          (x): x is [string, number, number] =>
            Array.isArray(x) &&
            (x[0] === 'op' || x[0] === 'ed') &&
            typeof x[1] === 'number' &&
            typeof x[2] === 'number',
        )
      : [];
    place();
    const want = at != null || segs.length > 0;
    if (want === active) return;
    active = want;
    if (active) mo.observe(document.documentElement, { childList: true, subtree: true });
    else {
      mo.disconnect();
      clearTimeout(slow);
      slow = 0;
    }
  });
}
