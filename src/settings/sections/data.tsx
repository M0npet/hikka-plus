/** Розділ «Дані»: скільки збережено, резервна копія у файл і назад, скидання, вхід після перезапуску, «Що нового». */
import { browser } from '#imports';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconExternal } from '../../ui/icons';
import { Button, Header } from '../../ui/kit';
import { WhatsNewSection } from '../../ui/whats-new';
import { WipeSection } from '../../ui/data-wipe';
import { dataStats, exportData, importData, resetAll, resetBindings, resetProgress, type DataStats } from '../data';
import type { SettingsMode } from '../types';

/** Кнопка небезпечної дії: перше натискання — «Точно?», друге — виконати. */
function ConfirmButton({ children, onConfirm }: { children: ReactNode; onConfirm: () => Promise<void> }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      variant={armed ? 'destructive-solid' : 'destructive'}
      size="sm"
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        void onConfirm();
      }}
    >
      {armed ? 'Точно? Натисни ще раз' : children}
    </Button>
  );
}

export default function DataSection({ mode }: { mode: SettingsMode }) {
  const [stats, setStats] = useState<DataStats | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const refresh = () => void dataStats().then(setStats);
  useEffect(refresh, []);

  const done = (text: string) => {
    setMsg(text);
    refresh();
  };

  const doExport = async () => {
    const { name, json } = await exportData();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMsg(`Збережено ${name}`);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const n = await importData(await f.text());
      done(`Відновлено записів: ${n}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <Header title="Дані на цьому пристрої" />
      <p className="hp-small hp-muted hp-set__hint">
        {stats ? `Тайтлів із прогресом: ${stats.progress} · з вибором джерела: ${stats.bindings}` : '…'}
      </p>

      <Header
        title="Резервна копія"
        hint="Прогрес, вибір джерел і налаштування у файлі JSON. Вхід у Hikka в копію не йде."
      />
      <div className="hp-set__actions">
        <Button variant="secondary" size="sm" onClick={() => void doExport()}>
          Зберегти копію
        </Button>
        {mode === 'page' ? (
          <>
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
              Відновити з файлу
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </>
        ) : (
          // Вибір файлу закриває popup (особливо у Firefox) — відновлюємо у вкладці.
          <Button
            variant="secondary"
            size="sm"
            title="Відкриється у вкладці: з маленького вікна браузер не дає вибрати файл"
            onClick={() => {
              void browser.tabs.create({ url: `${browser.runtime.getURL('/options.html')}#data` });
              window.close();
            }}
          >
            Відновити з файлу
            <IconExternal />
          </Button>
        )}
      </div>

      <Header
        title="Скинути"
        hint="Видаляє з цього пристрою і зі синхронізації. Якщо на іншому пристрої дані лишилися, вони можуть повернутися звідти."
      />
      <div className="hp-set__actions">
        <ConfirmButton onConfirm={() => resetProgress().then(() => done('Прогрес скинуто'))}>
          Прогрес читання
        </ConfirmButton>
        <ConfirmButton onConfirm={() => resetBindings().then(() => done('Вибір джерел скинуто'))}>
          Вибір джерел
        </ConfirmButton>
        <ConfirmButton onConfirm={() => resetAll().then(() => done('Усе скинуто (крім входу в Hikka)'))}>
          Усе
        </ConfirmButton>
      </div>
      {msg && <p className="hp-small hp-set__msg">{msg}</p>}
      <WipeSection />
      <WhatsNewSection />
    </>
  );
}
