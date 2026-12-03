/** Розділ «Читалка»: показ читалки, плашки й нові розділи, налаштування ранобе / манґи / манхви. */
import { useState } from 'react';
import { useCardsPrefs } from '../../cards/prefs';
import { DEFAULT_SETTINGS, updateSettings, useSettings } from '../../core/store';
import { ChapFields } from '../../features/chapter-settings';
import { MangaFields, NovelFields } from '../../features/reader/settings-panel';
import { IconReset } from '../../ui/icons';
import { Button, Header, SwitchRow, Tabs } from '../../ui/kit';
import type { SettingsMode } from '../types';

/** «▶ N нових розділів» на картках манґи й ранобе (src/cards/released.ts, 0.6.1). */
function ReadCardsField() {
  const [c, setC] = useCardsPrefs();
  return (
    <SwitchRow
      label="Плашки нових розділів"
      hint="«▶ N нових розділів» на тайтлах зі статусом «Читаю», якщо вони прив'язані до джерела (раз на 3 год перевіряємо, що вийшло)"
      checked={c.read}
      onChange={(read) => setC({ read })}
    />
  );
}

export default function ReaderSection({ mode }: { mode: SettingsMode }) {
  const s = useSettings();
  const [tab, setTab] = useState<'novel' | 'manga' | 'webtoon'>('novel');
  return (
    <>
      <Header title="Читалка">
        <Button
          variant="ghost"
          size="sm"
          title="Повернути всі налаштування читалки за замовчуванням"
          onClick={() => void updateSettings(() => DEFAULT_SETTINGS)}
        >
          <IconReset />
          Скинути
        </Button>
      </Header>
      <div className="hp-set__fields">
        <SwitchRow
          label="Показувати читалку"
          hint="Кнопка «Читати» і блок «Розділи» на сторінках манґи й ранобе"
          checked={s.enabled}
          onChange={(enabled) => void updateSettings((x) => ({ ...x, enabled }))}
        />
        <ReadCardsField />
        {s.enabled && <ChapFields mode={mode} />}
      </div>
      <Tabs
        value={tab}
        options={[
          ['novel', 'Ранобе'],
          ['manga', 'Манґа'],
          ['webtoon', 'Манхва'],
        ]}
        onChange={setTab}
        label="Тип читалки"
      />
      <div className="hp-set__fields">
        {tab === 'novel' ? (
          <NovelFields n={s.novel} />
        ) : (
          // Режим і ширина — свої для манґи й манхви; решта полів (зони, якість, яскравість…) спільні.
          <>
            <p className="hp-small hp-muted">Режим і ширина — окремо для манґи й манхви, решта налаштувань спільна.</p>
            <MangaFields
              key={tab}
              m={s.manga}
              modes={[
                tab === 'manga' ? ['modeManga', 'Режим читання'] : ['modeWebtoon', 'Режим читання (манхва й маньхуа)'],
              ]}
              widths={[tab === 'manga' ? 'width' : 'widthWebtoon']}
            />
          </>
        )}
        <SwitchRow
          label="Ховати панелі при прокрутці"
          hint="З'являються знову при прокрутці вгору або кліку"
          checked={s.autoHideBars}
          onChange={(autoHideBars) => void updateSettings((x) => ({ ...x, autoHideBars }))}
        />
      </div>
    </>
  );
}
