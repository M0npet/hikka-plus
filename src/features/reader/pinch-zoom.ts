/**
 * Масштаб манґи/манхви у стрічці й посторінково: щипок, Ctrl + колесо (і щипок тачпада), клавіші, перетягування.
 * Посторінково ще й звичайне колесо, коли сторінці нікуди прокручуватись у цей бік.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  type TouchEvent,
} from 'react';

export const MAX_ZOOM = 4;
/** Крок клавіш «+» / «−». */
const KEY_STEP = 1.25;
/** Тачпад шле дрібні deltaY, миша — ~100 за клацання: множник exp(−deltaY · WHEEL_K) дає ~×1,28 на клацання. */
const WHEEL_K = 0.0025;
/** Що зсунулося далі — уже перетягування, а не клік. */
const DRAG_MIN = 5;

const clampZoom = (z: number) => {
  const c = Math.max(1, Math.min(MAX_ZOOM, z));
  // Біля 1× — рівно 1×, щоб не лишалась ледь збільшена сторінка з прокруткою вбік.
  return c < 1.03 ? 1 : c;
};

const touchDist = (e: TouchEvent) => {
  const [a, b] = [e.touches[0]!, e.touches[1]!];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
};

/** Чи є куди прокрутити контейнер у бік колеса (1 px — запас на дробові scrollTop). */
const canScroll = (el: HTMLElement, dy: number) =>
  dy < 0 ? el.scrollTop > 1 : dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1;

/** Що лишається під курсором: точка всередині картинки (частка ширини/висоти) і де курсор на екрані. */
type Anchor = { el: Element; fx: number; fy: number; x: number; y: number };

/**
 * enabled — манґа/манхва (не ранобе). wheel — масштаб звичайним колесом (лише посторінково: у стрічці колесо гортає).
 * holdRef — палець на екрані (автопрокрутка тоді на паузі).
 */
export function usePinchZoom(scrollRef: RefObject<HTMLDivElement | null>, enabled: boolean, wheel = false) {
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const holdRef = useRef(false);
  const pinchRef = useRef<{ d0: number; z0: number } | null>(null);
  const anchorRef = useRef<Anchor | null>(null);
  const dragRef = useRef<{ x: number; y: number; sl: number; st: number; moved: boolean; id: number } | null>(null);
  const draggedRef = useRef(false);

  const apply = useCallback((z: number) => {
    zoomRef.current = z;
    setZoom(z);
  }, []);

  // Тримаємо під пальцями / курсором ту саму точку.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const a = anchorRef.current;
    if (a) {
      anchorRef.current = null;
      if (!a.el.isConnected) return;
      const r = a.el.getBoundingClientRect();
      el.scrollLeft += r.left + a.fx * r.width - a.x;
      el.scrollTop += r.top + a.fy * r.height - a.y;
    }
  }, [zoom, scrollRef]);

  /** Змінити масштаб, тримаючи на місці точку (x, y) екрана — над картинкою, якщо вона там є. */
  const zoomAt = useCallback(
    (z: number, x: number, y: number) => {
      const el = scrollRef.current;
      const next = clampZoom(z);
      if (!el || next === zoomRef.current) return;
      // Кілька подій до перемальовки — якір лишається від першої (картинка ще на старому місці).
      if (!anchorRef.current) {
        const root = el.getRootNode() as Document | ShadowRoot;
        const target =
          root.elementsFromPoint(x, y).find((n) => el.contains(n) && n.matches('.hp-strip__pg, .hp-page img')) ??
          el.querySelector('.hp-strip, .hp-page img');
        if (target) {
          const r = target.getBoundingClientRect();
          anchorRef.current = {
            el: target,
            fx: (x - r.left) / Math.max(1, r.width),
            fy: (y - r.top) / Math.max(1, r.height),
            x,
            y,
          };
        }
      }
      apply(next);
    },
    [scrollRef, apply],
  );

  // Ctrl + колесо. Слухач лише на нашому контейнері (не на документі), не пасивний — інакше браузер
  // масштабуватиме всю сторінку hikka.io.
  // Звичайне колесо (wheel) масштабує, лише коли прокручувати в цей бік нікуди: висока сторінка спершу
  // прокручується, як і раніше, а збільшену колесом вниз біля нижнього краю повертаємо до 1×.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !enabled) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && (!wheel || Math.abs(e.deltaX) > Math.abs(e.deltaY) || canScroll(el, e.deltaY))) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      zoomAt(zoomRef.current * Math.exp(-dy * WHEEL_K), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scrollRef, enabled, wheel, zoomAt]);

  /** Клавіші «+» / «−»: відносно центру екрана. */
  const zoomStep = useCallback(
    (dir: -1 | 1) => {
      const r = scrollRef.current?.getBoundingClientRect();
      if (!r) return;
      zoomAt(zoomRef.current * KEY_STEP ** dir, r.left + r.width / 2, r.top + r.height / 2);
    },
    [scrollRef, zoomAt],
  );

  // Щипок — свій і в стрічці, і посторінково: інакше браузер збільшує весь hikka.io разом із панелями читалки.
  // Точку між пальцями тримаємо на місці тим самим якорем, що й для колеса; тягнути збільшене — одним пальцем
  // (звичайна прокрутка контейнера).
  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    holdRef.current = true;
    if (e.touches.length === 2 && enabled) pinchRef.current = { d0: touchDist(e), z0: zoomRef.current };
  };
  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const p = pinchRef.current;
    if (!p || e.touches.length !== 2) return;
    const [a, b] = [e.touches[0]!, e.touches[1]!];
    const z = (p.z0 * touchDist(e)) / Math.max(1, p.d0);
    if (Math.abs(z - zoomRef.current) > 0.01) zoomAt(z, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
  };
  const onTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) pinchRef.current = null;
    if (e.touches.length === 0) holdRef.current = false;
  };

  // Збільшено — сторінку тягнемо мишею, як у переглядачах картинок.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    draggedRef.current = false;
    if (!enabled || zoomRef.current <= 1 || e.pointerType !== 'mouse' || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('a,button,input,select,textarea')) return;
    const el = e.currentTarget;
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      sl: el.scrollLeft,
      st: el.scrollTop,
      moved: false,
      id: e.pointerId,
    };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_MIN) return;
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.classList.add('hp-reader__scroll--dragging');
    }
    e.currentTarget.scrollLeft = d.sl - dx;
    e.currentTarget.scrollTop = d.st - dy;
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    draggedRef.current = d.moved;
    e.currentTarget.classList.remove('hp-reader__scroll--dragging');
  };
  /** Після перетягування клік не гортає сторінку й не ховає панелі. */
  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (!draggedRef.current) return;
    draggedRef.current = false;
    e.stopPropagation();
    e.preventDefault();
  };

  /** Подвійний тап, «0», плашка масштабу — назад до 1×. */
  const resetZoom = useCallback(() => {
    pinchRef.current = null;
    anchorRef.current = null;
    apply(1);
  }, [apply]);

  return {
    zoom,
    holdRef,
    resetZoom,
    zoomStep,
    touch: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
    drag: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClickCapture },
  };
}
