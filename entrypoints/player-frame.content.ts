/*
 * Лише всередині НАШОГО iframe плеєра (name="hikka-plus", див. PlayerFrame у src/watch/player-iframe.tsx).
 *
 * Підсвітка навколо плеєра (як Ambient mode на YouTube): раз на ~0.2 с зменшуємо поточний кадр
 * відео до 32×18 і шлемо пікселі (рядок RGB) на hikka.io — там їх розмивають за рамкою. Лише ЧИТАЄМО кадр, плеєр не чіпаємо.
 * Працює, лише коли hikka.io попросив (вимикач «Підсвітка» в налаштуваннях плеєра). Якщо кадр відео прочитати не можна
 * (чужий сервер без CORS, напр. реклама перед серією в Ashdi) — це відео пропускаємо й кажемо {off}, доки не з'явиться
 * читабельне (раніше вимикались назавжди — через рекламу в Ashdi підсвітки не було взагалі).
 *
 * Для Moon ще кажемо, який вигляд панелі вибрано в самому плеєрі ({bar}) — рамка під «Під кадром» вища.
 *
 * Перемотка ({seek}) — лише коли користувач натиснув «Пропустити» чи смужку міток.
 *
 * Fenix: мітки OP/ED він шле лише сайту AniHub, а на смужці прокрутки малює їх завжди (.fenix-marker-intro/-ending,
 * left/width у % від тривалості; вже з урахуванням вибраної озвучки). Читаємо їх звідти й шлемо {marks} — без запитів,
 * лише MutationObserver на смужці (мітки Fenix точні).
 *
 * Поріг зарахування серії: hikka.io шле {count: сек} — малюємо свою риску на смужці прокрутки
 * Moon (Plyr, .plyr__progress), Ashdi і Fenix (.fenix-progress-bar) — і на переглянутій серії; не шле, коли поріг = мітка ендингу самого плеєра.
 * Там же — відрізки OP/ED з AniSkip, коли в плеєра своїх міток немає ({segs}). Лише додаємо свій елемент hp-count (pointer-events: none), решту плеєра не чіпаємо.
 * Ashdi (PlayerJS): класів немає, смужку шукаємо за будовою (`ashdiBar`, перевірено 2026-11-26 на ashdi.vip/vod/104218).
 *
 * Навантаження (0.6.0): кадр — 5 разів на секунду (було 10) і без willReadFrequently — інакше браузер
 * тримає canvas у пам'яті процесора й щоразу копіює з відеокарти весь кадр 1080p; так масштабує відеокарта,
 * а читаємо лише 32×18. Плеєр поза екраном — hikka.io просить {on:false}. Відбитки кадрів і сканер міток прибрано.
 *
 * Частини — у src/frame/: ambient (підсвітка), fenix-marks, bar-marks (риска порогу, OP/ED на смужці),
 * controls (панель плеєра), input (клавіші, миша, {hold}), cursor, plyr-speed.
 *
 * Раніше тут були обхід стилю Hikka Features (0.5.2–0.5.4; вони виправили в 3.1.22) і замір панелі Moon,
 * щоб рамка ставала вищою (0.5.4–0.5.5) — замір розгойдував розкладку Moon у вузькому блоці (панель блимала), прибрано.
 */
import { ambient } from '@/src/frame/ambient';
import { countMark } from '@/src/frame/bar-marks';
import { controlsSync, uiEdge } from '@/src/frame/controls';
import { idleCursor } from '@/src/frame/cursor';
import { fenixMarks } from '@/src/frame/fenix-marks';
import { activity, holdControls, hotkeys } from '@/src/frame/input';
import { fixPlyrSpeed } from '@/src/frame/plyr-speed';

const FRAME_NAME = 'hikka-plus';

export default defineContentScript({
  matches: [
    'https://ashdi.vip/vod/*',
    'https://moonanime.art/iframe/*',
    'https://moonanime.net/iframe/*',
    'https://fenixplay.xyz/*',
  ],
  allFrames: true,
  runAt: 'document_idle',
  main() {
    if (window.parent === window) return;
    if (window.name !== FRAME_NAME) return;
    fixPlyrSpeed();
    ambient();
    idleCursor();
    if (location.hostname === 'fenixplay.xyz') fenixMarks();
    countMark();
    uiEdge();
    controlsSync();
    hotkeys();
    activity();
    holdControls();
    // Плеєр міг уже стартувати з 16× зі сховища (слід сканера 0.5.22) — перші 15 с повертаємо 1×. Подія ratechange
    // (не спливає — ловимо на document у фазі захоплення), без таймера.
    const fix = (e: Event) => {
      const v = e.target;
      if (v instanceof HTMLVideoElement && v.playbackRate > 4) v.playbackRate = 1;
    };
    document.addEventListener('ratechange', fix, true);
    for (const v of document.querySelectorAll('video')) if (v.playbackRate > 4) v.playbackRate = 1;
    window.setTimeout(() => document.removeEventListener('ratechange', fix, true), 15000);
  },
});
