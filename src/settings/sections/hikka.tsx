/** Розділ «Hikka»: вхід (OAuth, поки заморожено), синхронізація між пристроями, вигляд сайту Hikka. */
import { browser } from '#imports';
import { useEffect, useState } from 'react';
import { useCardsPrefs } from '../../cards/prefs';
import {
  authErrorItem,
  hikkaConfigured,
  hikkaDataOk,
  oauthUrl,
  requestHikkaData,
  returnItem,
  tokenItem,
  watchLoginItem,
} from '../../core/hikka-auth';
import { seasonOnItem } from '../../core/season';
import { syncOnItem } from '../../core/sync-flag';
import { autoSyncItem } from '../../features/hikka-sync';
import { Button, Header, SwitchRow } from '../../ui/kit';
import type { SettingsMode } from '../types';
import { useItem } from '../use-item';

/** Українські постери аніме, манґи й ранобе — загальний вимикач (src/cards/covers.ts). */
function UaCoversField() {
  const [c, setC] = useCardsPrefs();
  return (
    <SwitchRow
      label="Українські постери"
      hint="Замість оригінальних на картках і сторінках тайтлів. Аніме — україномовні постери з Mikai і каталогу VOC-ALL; манґа й ранобе — обкладинки з джерела, до якого тайтл прив'язаний (після першого відкриття)"
      checked={c.ua}
      onChange={(ua) => setC({ ua })}
    />
  );
}

/** Кнопка з меню при наведенні на постер картки (src/cards/poster-ui.ts). */
function PosterButtonField() {
  const [c, setC] = useCardsPrefs();
  return (
    <SwitchRow
      label="Кнопка на постерах"
      hint="З'являється при наведенні на постер: що нового (точне число серій і розділів) і вибір постера. На сторінці тайтлу — завжди"
      checked={c.btn}
      onChange={(btn) => setC({ btn })}
    />
  );
}

/** Сезонне оформлення разом із Hikka (src/core/season.ts). */
function SeasonField() {
  const on = useItem(seasonOnItem, true);
  return (
    <SwitchRow
      label="Сезонне оформлення"
      hint="Коли на Hikka ввімкнено сніжинки чи сакуру (налаштування Hikka → ефекти), меню, панелі й кнопки Hikka Plus теж стають морозними чи рожевими"
      checked={on}
      onChange={(v) => void seasonOnItem.setValue(v)}
    />
  );
}

export default function HikkaSection({ mode }: { mode: SettingsMode }) {
  const token = useItem(tokenItem, null);
  const error = useItem(authErrorItem, null);
  const autoSync = useItem(autoSyncItem, true);
  const syncOn = useItem(syncOnItem, true);

  const [dataOk, setDataOk] = useState(!import.meta.env.FIREFOX);
  useEffect(() => void hikkaDataOk().then(setDataOk), [token]);

  const login = () => {
    // Firefox: згода на передачу даних у Hikka (0.6.1) — першим ділом у кліку. Popup на запит дозволу закривається — тоді у вкладці.
    if (!dataOk && mode === 'popup') {
      void browser.tabs.create({ url: `${browser.runtime.getURL('/options.html')}#hikka` });
      window.close();
      return;
    }
    void requestHikkaData().then(async (ok) => {
      setDataOk(ok);
      if (!ok) {
        await authErrorItem.setValue('Без дозволу на передачу даних у Hikka вхід неможливий');
        return;
      }
      // Вхід почали з кнопки на сайті — повернемося на ту саму сторінку й з тим самим дозволом (серії аніме чи лише читання).
      const back = (await returnItem.getValue()) || '/';
      await returnItem.setValue(back);
      await authErrorItem.setValue(null);
      await browser.tabs.create({ url: oauthUrl(await watchLoginItem.getValue()) });
      if (mode === 'popup') window.close();
    });
  };

  return (
    <>
      <Header title="Акаунт Hikka" />
      {!hikkaConfigured() ? (
        <p className="hp-small hp-muted hp-set__hint">
          Вхід у Hikka через Hikka Plus тимчасово вимкнено. Серії й розділи підряд і далі відмічаються в Hikka — кнопкою
          «+1» у віджеті «у списку» на сторінці тайтлу, від вашого входу на сайті.
        </p>
      ) : token ? (
        <>
          <div className="hp-set__item">
            <span className="hp-grow hp-small">Підключено на цьому пристрої</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void tokenItem.setValue(null);
                void authErrorItem.setValue(null);
              }}
            >
              Вийти
            </Button>
          </div>
          <SwitchRow
            label="Оновлювати лічильник у Hikka"
            hint="Дочитав розділ — у твоєму списку Hikka стає стільки ж розділів"
            checked={autoSync}
            onChange={(v) => void autoSyncItem.setValue(v)}
          />
        </>
      ) : (
        <div className="hp-set__item">
          <span className="hp-grow hp-small hp-muted">
            Підключи свій список Hikka, щоб прочитане записувалося туди
            {import.meta.env.FIREFOX &&
              !dataOk &&
              '. Firefox спитає дозволу передавати в Hikka токен входу й прочитане/переглянуте'}
          </span>
          <Button variant="default" size="sm" onClick={() => void login()}>
            Увійти
          </Button>
        </div>
      )}
      {error && <p className="hp-small hp-set__error">{error}</p>}

      <Header title="Між пристроями" />
      <SwitchRow
        label="Синхронізація"
        hint="Прогрес читання й перегляду (серія та місце в ній), обрані джерела й налаштування — через акаунт браузера (Firefox Sync / Google). Без нашого сервера."
        checked={syncOn}
        onChange={(v) => void syncOnItem.setValue(v)}
      />

      <Header title="Сайт Hikka" />
      <UaCoversField />
      <PosterButtonField />
      <SeasonField />
    </>
  );
}
