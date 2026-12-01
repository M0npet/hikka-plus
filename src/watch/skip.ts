import { useEffect, useRef, useState, type RefObject } from 'react';
import { skipAt, type PosStore, type SkipState } from './over-state';
import type { WatchPrefs } from './watch-store';
import type { MarksInfo } from './watch-root';

/**
 * Пропуск OP/ED: який шматок зараз (для кнопки «Пропустити» і клавіші S), перемотка й автопропуск.
 * Автопропуск — лише раз за серію і лише на початку шматка: повернулися назад, щоб подивитися, — не заважаємо.
 */
export function useSkip({
  mk,
  ep,
  prefs,
  posStore,
  seekRef,
}: {
  /** Мітки поточної серії (null — вимкнено або ще немає). */
  mk: MarksInfo | null;
  ep: number;
  prefs: WatchPrefs;
  posStore: PosStore;
  seekRef: RefObject<((sec: number) => void) | null>;
}) {
  const [skip, setSkip] = useState<(SkipState & { ep: number }) | null>(null);
  // Мітки читаємо в onTime плеєра — свіжі, з ref.
  const mkRef = useRef(mk);
  mkRef.current = mk;
  const skipped = useRef(new Set<string>());
  const skipNow = mk && skip && skip.ep === ep ? skip : null;

  const doSkip = (kind: 'op' | 'ed', to: number) => {
    skipped.current.add(`${ep}:${kind}`);
    seekRef.current?.(to);
  };

  /** Після ендингу ще є що дивитися (сцена після титрів / анонс) — тоді «Пропустити ендинг» веде туди. */
  const afterEd = (edEnd: number) => {
    const d = posStore.get()?.d ?? 0;
    return d > 0 && d - edEnd > 20;
  };

  /** Позиція з плеєра (ціла секунда): оновити поточний шматок, лише якщо він змінився. */
  const noteTime = (atEp: number, t: number) => {
    const next = skipAt(mkRef.current, t);
    setSkip((x) =>
      x?.ep === atEp && x.kind === next?.kind && x.seg.s === next.seg.s && x.seg.e === next.seg.e
        ? x
        : next
          ? { ...next, ep: atEp }
          : null,
    );
  };

  // Автопропуск — коли почався новий шматок OP/ED (вид, початок) або серія; решта (налаштування, позиція) — свіжа, з ref:
  // зміна налаштувань посеред шматка сама не перемотує.
  const autoSkipRef = useRef(() => {});
  autoSkipRef.current = () => {
    if (!skipNow) return;
    const auto = skipNow.kind === 'op' ? prefs.skipOp : prefs.skipEd;
    const now = posStore.get();
    if (!auto || skipped.current.has(`${ep}:${skipNow.kind}`) || !now || now.ep !== ep || now.t > skipNow.seg.s + 3)
      return;
    doSkip(skipNow.kind, skipNow.seg.e);
  };
  const skipKind = skipNow?.kind;
  const skipStart = skipNow?.seg.s;
  useEffect(() => autoSkipRef.current(), [skipKind, skipStart, ep]);

  return { skipNow, doSkip, afterEd, noteTime };
}
