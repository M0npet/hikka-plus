/*
 * Попередження «браузер видаляє дані hikka.io при закритті» (src/core/data-wipe.ts): плашка на hikka.io і картка у
 * вікні по іконці, з кроками й кнопками «Копіювати», щоб швидко додати hikka.io у винятки. «Готово» ховає до
 * наступного разу, коли браузер знову зітре дані; виняток спрацював — попередження зникає саме.
 * Ті самі кроки й стан — завжди в «Дані» (`WipeSection`), щоб знайти їх і без попередження.
 */
import { useEffect, useState } from 'react';
import { hideWipe, siteOkItem, wipeItem, wipeVisible, type Wipe } from '../core/data-wipe';
import { Button, Header } from './kit';
import { IconClose } from './icons';

const FIREFOX = import.meta.env.FIREFOX;
const SITE = 'https://hikka.io';
const CHROME_PAGE = 'chrome://settings/content/siteData';
const FIREFOX_PAGE = 'about:preferences#privacy';

function useWipe() {
  const [w, setW] = useState<Wipe | null>(null);
  useEffect(() => {
    void wipeItem.getValue().then(setW);
    return wipeItem.watch((x) => setW(x ?? null));
  }, []);
  return wipeVisible(w) ? w : null;
}

export const wipeTitle = (w: Wipe) =>
  w.site || w.tip ? 'Браузер видаляє дані hikka.io при закритті' : 'Браузер видалив дані Hikka Plus';

/** Кнопка «Копіювати …» з відміткою «Скопійовано». */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() =>
        void navigator.clipboard
          ?.writeText(text)
          .then(() => setCopied(true))
          .catch(() => {})
      }
    >
      {copied ? 'Скопійовано' : label}
    </Button>
  );
}

/**
 * Кроки «додати hikka.io у винятки». Назви — як у браузері українською, в дужках — англійською (LibreWolf
 * за замовчуванням англійський). Сторінку налаштувань розширення відкрити не може (about: і chrome: заборонені) —
 * лише скопіювати адресу.
 */
export function WipeSteps({ ext }: { ext?: boolean }) {
  return FIREFOX ? (
    <>
      <ol className="hp-news__list hp-wipe__steps">
        <li className="hp-small">
          Відкрийте нову вкладку й вставте в адресний рядок <code>{FIREFOX_PAGE}</code> (перша кнопка нижче її копіює).
        </li>
        <li className="hp-small">
          У розділі «Куки та дані сайтів» (Cookies and Site Data) натисніть «Керувати винятками…» (Manage Exceptions…).
        </li>
        <li className="hp-small">
          У поле «Адреса вебсайту» (Address of website) вставте <code>{SITE}</code> (друга кнопка) і натисніть
          «Дозволити» (Allow) — не «Дозволити для сеансу».
        </li>
        <li className="hp-small">
          «Зберегти зміни» (Save Changes). Увійдіть на hikka.io ще раз — більше вхід не злітатиме.
        </li>
        <li className="hp-small">
          Не допомогло? Там само в «Історія» (History) відкрийте налаштування очищення при закритті й зніміть галочку
          «Налаштування сайтів» (Site settings) — разом з ними браузер стирає й винятки.
        </li>
        {ext ? (
          <li className="hp-small">
            Якщо налаштування Hikka Plus скидаються й далі — там само зніміть галочку «Видаляти куки та дані сайтів при
            закритті» (Delete cookies and site data when … is closed).
          </li>
        ) : null}
      </ol>
      <div className="hp-set__actions">
        <CopyButton text={FIREFOX_PAGE} label="Копіювати адресу налаштувань" />
        <CopyButton text={SITE} label={`Копіювати ${SITE}`} />
      </div>
    </>
  ) : (
    <>
      <ol className="hp-news__list hp-wipe__steps">
        <li className="hp-small">
          Відкрийте нову вкладку й вставте в адресний рядок <code>{CHROME_PAGE}</code> (кнопка нижче її копіює).
        </li>
        <li className="hp-small">
          У списку сайтів, яким дозволено зберігати дані (Allowed to save data on your device), натисніть «Додати»
          (Add), введіть <code>[*.]hikka.io</code> і ще раз «Додати».
        </li>
        <li className="hp-small">Увійдіть на hikka.io ще раз — більше вхід не злітатиме.</li>
      </ol>
      <div className="hp-set__actions">
        <CopyButton text={CHROME_PAGE} label="Копіювати адресу налаштувань" />
      </div>
    </>
  );
}

function WipeBody({ w }: { w: Wipe }) {
  const why = w.site
    ? 'Після перезапуску ви щоразу виходите з Hikka — тоді «+1» у віджеті Hikka не спрацьовує, і серії та розділи не відмічаються.'
    : w.tip
      ? `${w.tip} за замовчуванням видаляє куки й дані сайтів при закритті: ви щоразу виходитимете з Hikka, і серії та розділи не відмічатимуться.`
      : 'Після перезапуску браузер стер налаштування й прогрес Hikka Plus.';
  return (
    <>
      <p className="hp-small">{why}</p>
      <p className="hp-small">
        Розширення не може змінити налаштування браузера саме — додайте hikka.io у винятки, це хвилина:
      </p>
      <WipeSteps ext={!!w.ext} />
      <div className="hp-set__actions">
        <Button size="sm" onClick={() => void hideWipe()}>
          Готово
        </Button>
      </div>
    </>
  );
}

/** hikka.io: плашка внизу праворуч (над «Що нового»). */
export function WipeToast() {
  const w = useWipe();
  if (!w) return null;
  return (
    <div className="hp-news-toast hp-wipe" role="status">
      <div className="hp-news-toast__head">
        <span className="hp-grow">{wipeTitle(w)}</span>
        <button
          type="button"
          className="hp-news-toast__x"
          aria-label="Закрити"
          title="Закрити"
          onClick={() => void hideWipe()}
        >
          <IconClose />
        </button>
      </div>
      <WipeBody w={w} />
    </div>
  );
}

/** Вікно по іконці: та сама картка вгорі. */
export function WipeCard() {
  const w = useWipe();
  if (!w) return null;
  return (
    <div className="hp-dub-news hp-news-card hp-wipe">
      <Header title={wipeTitle(w)} />
      <WipeBody w={w} />
    </div>
  );
}

/** «Дані»: чи переживають дані hikka.io перезапуск, і кроки — завжди, не лише коли є попередження. */
export function WipeSection() {
  const [ok, setOk] = useState(false);
  const [w, setW] = useState<Wipe | null>(null);
  useEffect(() => {
    void siteOkItem.getValue().then(setOk);
    void wipeItem.getValue().then(setW);
    const a = siteOkItem.watch((v) => setOk(!!v));
    const b = wipeItem.watch((v) => setW(v ?? null));
    return () => {
      a();
      b();
    };
  }, []);
  const status = w?.site
    ? 'Браузер стирає дані hikka.io при закритті — після перезапуску ви не ввійшли в Hikka.'
    : ok
      ? 'Дані hikka.io переживають перезапуск браузера — усе гаразд.'
      : w?.tip
        ? `${w.tip} за замовчуванням стирає дані сайтів при закритті. Перевіримо після наступного перезапуску.`
        : 'Ще не перевірено: перезапустіть браузер і відкрийте hikka.io.';
  return (
    <>
      <Header
        title="Вхід у Hikka після перезапуску"
        hint="Якщо браузер видаляє куки й дані сайтів при закритті (LibreWolf так робить за замовчуванням), ви щоразу виходите з Hikka"
      />
      <div className="hp-wipe hp-wipe--set" data-ok={(ok && !w?.site) || undefined}>
        <p className="hp-small">{status}</p>
        {!(ok && !w?.site) && <WipeSteps />}
      </div>
    </>
  );
}
