/**
 * «Головна» вікна налаштувань: те, що просить уваги (стерті дані сайту, нові серії й розділи), «Що нового»
 * і кілька головних вимикачів. Решта — у своїх розділах.
 */
import { useCardsPrefs } from '../../cards/prefs';
import { updateSettings, useSettings } from '../../core/store';
import { syncOnItem } from '../../core/sync-flag';
import { ChapPopupNews } from '../../features/chapter-settings';
import { WipeCard } from '../../ui/data-wipe';
import { Header, SwitchRow } from '../../ui/kit';
import { WhatsNewLog } from '../../ui/whats-new';
import { DubPopupNews } from '../../watch/dub-settings';
import { useWatchPrefs } from '../../watch/watch-store';
import { useItem } from '../use-item';

function MainSwitches() {
  const s = useSettings();
  const [w, setW] = useWatchPrefs();
  const [c, setC] = useCardsPrefs();
  const syncOn = useItem(syncOnItem, true);
  return (
    <div className="hp-set__group">
      <SwitchRow
        label="Читалка манґи й ранобе"
        checked={s.enabled}
        onChange={(enabled) => void updateSettings((x) => ({ ...x, enabled }))}
      />
      <SwitchRow label="Плеєр аніме" checked={w.enabled} onChange={(enabled) => setW({ enabled })} />
      <SwitchRow label="«Українською» під плеєром" checked={w.voc !== false} onChange={(voc) => setW({ voc })} />
      <SwitchRow
        label="Підсвітка навколо плеєра"
        checked={w.ambient !== false}
        onChange={(ambient) => setW({ ambient })}
      />
      <SwitchRow label="Українські постери" checked={c.ua} onChange={(ua) => setC({ ua })} />
      <SwitchRow label="Синхронізація між пристроями" checked={syncOn} onChange={(v) => void syncOnItem.setValue(v)} />
    </div>
  );
}

export default function HomeSection() {
  return (
    <>
      <WipeCard />
      <DubPopupNews />
      <ChapPopupNews />
      <WhatsNewLog />
      <Header title="Головне" />
      <MainSwitches />
    </>
  );
}
