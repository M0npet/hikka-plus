/**
 * Тема Hikka для вікна налаштувань: content script на hikka.io запам'ятовує, яка тема й кольори
 * зараз у користувача (світла/темна, акцент, радіус — Hikka дозволяє їх змінювати), а popup і
 * вкладка налаштувань малюють себе так само. Поки hikka.io ще не відкривали — системна тема.
 */
import { storage } from '#imports';
import { whenIdle } from './idle';

/** Змінні теми Hikka, від яких залежать наші стилі (style.css: --hp-* ← ці). */
const VARS = [
  '--background',
  '--foreground',
  '--card',
  '--popover',
  '--primary',
  '--primary-foreground',
  '--primary-border',
  '--secondary',
  '--secondary-foreground',
  '--muted',
  '--muted-foreground',
  '--accent',
  '--border',
  '--input',
  '--ring',
  '--surface',
  '--surface-inset',
  '--radius',
  '--destructive',
  '--destructive-foreground',
  '--destructive-border',
];

export interface SiteTheme {
  dark: boolean;
  vars: Record<string, string>;
}

export const siteThemeItem = storage.defineItem<SiteTheme | null>('local:hp:siteTheme', { fallback: null });

function capture(): SiteTheme {
  const cs = getComputedStyle(document.documentElement);
  const vars: Record<string, string> = {};
  for (const v of VARS) {
    const val = cs.getPropertyValue(v).trim();
    // Лише значення без посилань на інші змінні — у вікні налаштувань їх немає.
    if (val && !val.includes('var(') && val.length < 200) vars[v] = val;
  }
  return { dark: document.documentElement.classList.contains('dark'), vars };
}

/** Content script: зберігати тему Hikka зараз і щоразу, коли користувач її змінить. */
export function trackSiteTheme(onCleanup: (fn: () => void) => void) {
  let last = '';
  let cancel: (() => void) | undefined;
  // Читаємо тему, коли браузер вільний: getComputedStyle посеред змін сторінки змушує синхронно перерахувати стилі
  // всього документа (замір: ~50 мс на каталозі з сотнями карток), а в простої вони вже пораховані.
  const save = () => {
    if (cancel) return;
    cancel = whenIdle(() => {
      cancel = undefined;
      const t = capture();
      if (!Object.keys(t.vars).length) return;
      const json = JSON.stringify(t);
      if (json === last) return;
      last = json;
      void siteThemeItem.setValue(t).catch(() => {});
    });
  };
  // Те, що вже збережено, — щоб не переписувати ту саму тему при кожному завантаженні сторінки.
  void siteThemeItem
    .getValue()
    .then((t) => {
      if (t && !last) last = JSON.stringify(t);
    })
    .catch(() => {})
    .finally(save);
  // Свої <style> у head (сезон, скло, наведення) тему Hikka не міняють — не будять.
  const ours = (n: Node) => n instanceof Element && n.id.startsWith('hikka-plus');
  const obs = new MutationObserver((recs) => {
    if (recs.some((r) => r.type === 'attributes' || ![...r.addedNodes, ...r.removedNodes].every(ours))) save();
  });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
  obs.observe(document.head, { childList: true });
  onCleanup(() => {
    obs.disconnect();
    cancel?.();
  });
}
