/*
 * Скляна панель кнопок поверх плеєра (ліворуч угорі — серії/озвучка/плеєр, праворуч — Мітки/⚙/світло/розмір).
 * Видимість рахує WatchBlock: у такт панелі самого плеєра ({ctl}), інакше за таймером TOOLS_IDLE (overlay-hold.ts).
 */
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../ui/kit';
import type { PlayerKind } from './types';

type ToolsPanelProps = {
  left?: boolean;
  kind: PlayerKind;
  on: boolean;
  /** Перехід панелі самого плеєра: наша з'являється/зникає з тією ж тривалістю й кривою. */
  ctl: { ms: number; ease: string } | null;
  /** Миша на панелі — її не ховаємо, навіть якщо плеєр на мить сховав свою. */
  onHover: (on: boolean) => void;
  children: ReactNode;
};

export function ToolsPanel({ left, kind, on, ctl, onHover, children }: ToolsPanelProps) {
  return (
    <div
      className={cx(
        'hp-watch__tools',
        left && 'hp-watch__tools--left',
        `hp-watch__tools--${kind}`,
        on && 'hp-watch__tools--on',
        ctl && 'hp-watch__tools--sync',
      )}
      style={ctl ? ({ '--hp-ctl-ms': `${ctl.ms}ms`, '--hp-ctl-ease': ctl.ease } as CSSProperties) : undefined}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      {children}
    </div>
  );
}
