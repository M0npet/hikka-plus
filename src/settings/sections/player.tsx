/** Розділ «Плеєр»: блок «Перегляд» на сторінці аніме, плашки на картках, нові серії, підсвітка, свої плеєри. */
import { useCardsPrefs } from '../../cards/prefs';
import { DeviceLights } from '../../lights/settings';
import { Field, Header, Slider, SwitchRow, Tabs } from '../../ui/kit';
import { AmbientFields, MenuOpacityField } from '../../watch/ambient-fields';
import { DubFields } from '../../watch/dub-settings';
import { DEFAULT_WIDE_ANIM, NEXT_COUNTDOWN, useWatchPrefs, vocSide } from '../../watch/watch-store';
import { TemplateFields } from '../custom-settings';
import type { SettingsMode } from '../types';

/** Плашки на картках аніме (src/cards/): «▶ N нових»; блок у віконці картки (src/cards/popup.ts) і в трекері на головній (tracker.ts); «Серія N через X дн.». */
function CardsFields() {
  const [c, setC] = useCardsPrefs();
  return (
    <>
      <SwitchRow
        label="Плашки на картках"
        hint="«▶ N нових» на тайтлах, які ви дивитесь (каталог, календар, ваші списки на Hikka)"
        checked={c.on}
        onChange={(on) => setC({ on })}
      />
      <SwitchRow
        label="Блок у віконці картки"
        hint="При наведенні на картку: переглянуто/прочитано, скільки нових, коли наступна серія, «Продовжити» — аніме, манґа й ранобе"
        checked={c.pop}
        onChange={(pop) => setC({ pop })}
      />
      <SwitchRow
        label="Блок у трекері на головній"
        hint="Під «Дивлюсь» / «Читаю» на головній Hikka: «Продовжити» з місця, де зупинились, нові серії в озвучці, коли наступна серія"
        checked={c.trk}
        onChange={(trk) => setC({ trk })}
      />
      <SwitchRow
        label="Коли наступна серія"
        hint="«Серія N · через X дн.» за розкладом Hikka — у віконці картки, у трекері на головній і в таблиці списків"
        checked={c.next}
        onChange={(next) => setC({ next })}
      />
    </>
  );
}

/** Плеєр аніме (блок «Перегляд» на сторінці аніме). */
export default function PlayerSection({ mode }: { mode: SettingsMode }) {
  const [w, setW] = useWatchPrefs();
  return (
    <>
      <Header title="Плеєр аніме" />
      <div className="hp-set__fields">
        <SwitchRow
          label="Показувати плеєр"
          hint="Блок «Перегляд» на сторінці аніме: серії з Mikai та AnimeON"
          checked={w.enabled}
          onChange={(enabled) => setW({ enabled })}
        />
        <CardsFields />
        <DubFields mode={mode} />
        <SwitchRow
          label="На всю ширину"
          hint="Режим «Ширше»: блок на всю ширину сторінки під верхніми картками; запам'ятовується між тайтлами"
          checked={!!w.wide}
          onChange={(wide) => setW({ wide })}
        />
        <Slider
          label="Анімація «Ширше»"
          value={w.wideAnim ?? DEFAULT_WIDE_ANIM}
          min={0}
          max={800}
          step={40}
          format={(v) => (v ? `${v} мс` : 'вимк.')}
          onChange={(wideAnim) => setW({ wideAnim })}
        />
        <SwitchRow
          label="Автоперехід"
          hint="Наступна серія після кінця поточної; вручну — клавіша N у плеєрі"
          checked={w.autoNext}
          onChange={(autoNext) => setW({ autoNext })}
        />
        <SwitchRow
          label="Відлік на ендингу"
          hint={`Кнопка «Наступна серія» — і через ${NEXT_COUNTDOWN} с перехід сам`}
          checked={!!w.nextCountdown}
          onChange={(nextCountdown) => setW({ nextCountdown })}
        />
        <SwitchRow
          label="Типи серій"
          hint="Філер, змішаний, канон аніме — позначка в сітці серій, як на Mikai (довгі тайтли)"
          checked={w.fillers !== false}
          onChange={(fillers) => setW({ fillers })}
        />
        <SwitchRow
          label="Українською"
          hint="Хто озвучив чи субтитрував аніме, статус і де дивитись — з каталогу VOC-ALL"
          checked={w.voc !== false}
          onChange={(voc) => setW({ voc })}
        />
        {w.voc !== false && (
          <>
            <Field
              label="Де показувати «Українською»"
              hint="Праворуч — над «Посилання» Hikka; на телефоні це нижче опису"
            >
              <Tabs
                value={vocSide(w) ? 'side' : 'player'}
                options={[
                  ['side', 'Праворуч'],
                  ['player', 'Під плеєром'],
                ]}
                onChange={(vocAt) => setW({ vocAt })}
                label="Де показувати «Українською»"
              />
            </Field>
            <SwitchRow
              label="Посилання на роздачі"
              hint="Кнопка «Толока» з назвою роздачі в рядку релізу"
              checked={w.vocTl !== false}
              onChange={(vocTl) => setW({ vocTl })}
            />
          </>
        )}
        <SwitchRow
          label="Далі з «Дивлюсь»"
          hint="На останній серії без наступного сезону — інший тайтл з вашого списку на Hikka (потрібен вхід на hikka.io)"
          checked={w.upNext !== false}
          onChange={(upNext) => setW({ upNext })}
        />
        <SwitchRow
          label="Мітки опенінгу й ендингу"
          hint="Смужка під плеєром і кнопка «Пропустити» — мітки з плеєра, інакше приблизні з AniSkip"
          checked={w.marks !== false}
          onChange={(marks) => setW({ marks })}
        />
        {w.marks !== false && (
          <>
            <SwitchRow
              label="Пропускати опенінг сам"
              hint="Вручну — кнопка над плеєром або клавіша S у плеєрі"
              checked={!!w.skipOp}
              onChange={(skipOp) => setW({ skipOp })}
            />
            <SwitchRow
              label="Пропускати ендинг сам"
              hint="Серія все одно зараховується"
              checked={!!w.skipEd}
              onChange={(skipEd) => setW({ skipEd })}
            />
          </>
        )}
        <MenuOpacityField prefs={w} onPrefs={setW} />
        <SwitchRow
          label="Підсвітка"
          hint="Кольори з відео навколо плеєра, як Ambient mode на YouTube"
          checked={w.ambient !== false}
          onChange={(ambient) => setW({ ambient })}
        />
        {w.ambient !== false && <AmbientFields prefs={w} onPrefs={setW} />}
        <SwitchRow
          label="Підсвітка пристроїв (експериментально)"
          hint="Кольори з відео на Philips TV Ambilight, WLED, Philips Hue, Razer Chroma у вашій мережі. Перевірено лише за документацією"
          checked={!!w.devices}
          onChange={(devices) => setW({ devices })}
        />
        {w.devices && <DeviceLights mode={mode} />}
        <SwitchRow
          label="Відмічати серії в Hikka"
          hint="Серія зараховується, коли дійшли до ендингу (або за 1:30 до кінця)"
          checked={w.hikkaSync}
          onChange={(hikkaSync) => setW({ hikkaSync })}
        />
      </div>
      <TemplateFields />
    </>
  );
}
