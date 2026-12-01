/** Кнопка ⚙ «Налаштування плеєра» на правій панелі поверх плеєра (з watch-block.tsx). */
import { useEffect, useRef, useState } from 'react';
import { Button, SwitchRow } from '../ui/kit';
import { IconSettings } from '../ui/icons';
import { NEXT_COUNTDOWN, type WatchPrefs } from './watch-store';
import { AmbientFields, MenuOpacityField } from './ambient-fields';

/** Меню налаштувань плеєра. onOpen — щоб панель кнопок не ховалась, поки меню відкрите. */
export function SettingsTool({
  prefs,
  onPrefs,
  onOpen,
}: {
  prefs: WatchPrefs;
  onPrefs: (p: Partial<WatchPrefs>) => void;
  onOpen: (on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const set = (on: boolean) => {
    setOpen(on);
    onOpen(on);
  };
  const ambient = prefs.ambient !== false;
  const marksOn = prefs.marks !== false;
  // Меню закривається кліком поза ним, Esc і кліком у плеєр (iframe забирає фокус — у вікна blur).
  useEffect(() => {
    if (!open || !wrap.current) return;
    const root = wrap.current.getRootNode() as Document | ShadowRoot;
    const close = () => {
      setOpen(false);
      onOpen(false);
    };
    const onRoot = (e: Event) => !wrap.current?.contains(e.target as Node) && close();
    const onDoc = (e: Event) => root instanceof ShadowRoot && e.target !== root.host && close();
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    root.addEventListener('pointerdown', onRoot, true);
    if (root !== document) document.addEventListener('pointerdown', onDoc, true);
    window.addEventListener('keydown', onEsc, true);
    window.addEventListener('blur', close);
    return () => {
      root.removeEventListener('pointerdown', onRoot, true);
      document.removeEventListener('pointerdown', onDoc, true);
      window.removeEventListener('keydown', onEsc, true);
      window.removeEventListener('blur', close);
    };
    // onOpen — сеттер useState з батька, стабільний.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <div className="hp-select" ref={wrap}>
      <Button
        variant="ghost"
        size="sm"
        icon
        className="hp-watch__tool"
        aria-label="Налаштування плеєра"
        title="Налаштування плеєра"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        <IconSettings />
      </Button>
      {open && (
        <div className="hp-popover hp-popover--end hp-watch__menu">
          <SwitchRow
            label="Автоперехід"
            hint="Наступна серія після кінця поточної; вручну — клавіша N у плеєрі"
            checked={prefs.autoNext}
            onChange={(v) => onPrefs({ autoNext: v })}
          />
          <SwitchRow
            label="Відлік на ендингу"
            hint={`Кнопка «Наступна серія» — і через ${NEXT_COUNTDOWN} с перехід сам`}
            checked={!!prefs.nextCountdown}
            onChange={(v) => onPrefs({ nextCountdown: v })}
          />
          <SwitchRow
            label="Далі з «Дивлюсь»"
            hint="На останній серії без наступного сезону — інший тайтл з вашого списку на Hikka"
            checked={prefs.upNext !== false}
            onChange={(v) => onPrefs({ upNext: v })}
          />
          <SwitchRow
            label="Відмічати в Hikka"
            hint="Серія зараховується, коли дійшли до ендингу"
            checked={prefs.hikkaSync}
            onChange={(v) => onPrefs({ hikkaSync: v })}
          />
          <SwitchRow
            label="Мітки опенінгу й ендингу"
            hint="З плеєра, інакше приблизні з AniSkip"
            checked={marksOn}
            onChange={(v) => onPrefs({ marks: v })}
          />
          {marksOn && (
            <>
              <SwitchRow
                label="Пропускати опенінг сам"
                hint="Вручну — кнопка над плеєром або клавіша S у плеєрі"
                checked={!!prefs.skipOp}
                onChange={(v) => onPrefs({ skipOp: v })}
              />
              <SwitchRow
                label="Пропускати ендинг сам"
                checked={!!prefs.skipEd}
                onChange={(v) => onPrefs({ skipEd: v })}
              />
            </>
          )}
          <MenuOpacityField prefs={prefs} onPrefs={onPrefs} />
          <SwitchRow
            label="Підсвітка"
            hint="Кольори з відео навколо плеєра"
            checked={ambient}
            onChange={(v) => onPrefs({ ambient: v })}
          />
          {ambient && <AmbientFields prefs={prefs} onPrefs={onPrefs} />}
        </div>
      )}
    </div>
  );
}
