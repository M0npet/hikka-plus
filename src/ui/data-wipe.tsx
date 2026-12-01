/*
 * Попередження «браузер видаляє дані hikka.io при закритті» (src/core/data-wipe.ts): плашка на hikka.io і картка у
 * вікні по іконці, з кроками й кнопкою «Копіювати», щоб швидко додати hikka.io у винятки. «Готово» ховає до
 * наступного разу, коли браузер знову зітре дані; виняток спрацював — попередження зникає саме.
 */
import { useEffect, useState } from 'react';
import { hideWipe, wipeItem, wipeVisible, type Wipe } from '../core/data-wipe';
import { Button, Header } from './kit';
import { IconClose } from './icons';

const FIREFOX = import.meta.env.FIREFOX;
const SITE = 'https://hikka.io';
const CHROME_PAGE = 'chrome://settings/content/siteData';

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

function WipeBody({ w }: { w: Wipe }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    void navigator.clipboard
      ?.writeText(FIREFOX ? SITE : CHROME_PAGE)
      .then(() => setCopied(true))
      .catch(() => {});
  const why = w.site
    ? 'Після перезапуску ви щоразу виходите з Hikka — тоді «+1» у віджеті Hikka не спрацьовує, і серії та розділи не відмічаються.'
    : w.tip
      ? `${w.tip} за замовчуванням видаляє куки й дані сайтів при закритті: ви щоразу виходитимете з Hikka, і серії та розділи не відмічатимуться.`
      : 'Після перезапуску браузер стер налаштування й прогрес Hikka Plus.';
  return (
    <>
      <p className="hp-small">{why}</p>
      <p className="hp-small">Додайте hikka.io у винятки — це 10 секунд:</p>
      {FIREFOX ? (
        <ol className="hp-news__list hp-wipe__steps">
          <li className="hp-small">
            Найшвидше (LibreWolf): на hikka.io натисніть щит ліворуч від адреси й увімкніть «завжди зберігати куки й
            дані» для цього сайту.
          </li>
          <li className="hp-small">
            Або: Налаштування → Приватність і захист → Куки та дані сайтів → Керувати винятками → вставте {SITE} →
            Дозволити → Зберегти зміни.
          </li>
          {w.ext ? (
            <li className="hp-small">
              Якщо налаштування Hikka Plus скидаються й далі — вимкніть там само видалення куків і даних сайтів при
              закритті.
            </li>
          ) : null}
        </ol>
      ) : (
        <ol className="hp-news__list hp-wipe__steps">
          <li className="hp-small">Відкрийте нову вкладку й вставте адресу налаштувань (кнопка нижче її копіює).</li>
          <li className="hp-small">
            У списку сайтів, яким дозволено завжди зберігати дані, натисніть «Додати» й введіть [*.]hikka.io.
          </li>
        </ol>
      )}
      <div className="hp-set__actions">
        <Button variant="ghost" size="sm" onClick={copy}>
          {copied ? 'Скопійовано' : FIREFOX ? `Копіювати ${SITE}` : 'Копіювати адресу налаштувань'}
        </Button>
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
