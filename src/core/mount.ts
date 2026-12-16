import { browser, type ContentScriptContext } from '#imports';
import { createElement, type ReactNode } from 'react';
import { ThemeRoot } from '../ui/kit';
import { onBodyMutations } from './dom-watch';
import { createRoot } from 'react-dom/client';

/*
 * Shadow DOM наших блоків — свій, без createShadowRootUi з WXT: той на кожне монтування заново вантажив content.css
 * (64 КБ), міняв у ньому :root і проганяв регулярку по всьому тексту, а Hikka перемальовує сторінку й ми монтуємо
 * блоки знову й знову. Текст стилів вантажимо раз на сторінку. Будова та сама: хост <hikka-plus-…> → відкритий
 * Shadow DOM → <style> + <div> (у нього рендеримо).
 */
let cssText: Promise<string> | undefined;
const shadowCss = () =>
  (cssText ??= fetch((browser.runtime.getURL as (p: string) => string)('/content-scripts/content.css'))
    .then((r) => r.text())
    .catch(() => ''));

type Place = { anchor: Element; append: 'first' | 'last' | 'before' | 'after' };

/** Хост із Shadow DOM і стилями, вставлений біля якоря; у `container` рендеримо. */
async function shadowUi(name: string, place: () => Place | null, modal?: number) {
  const css = await shadowCss();
  const at = place(); // якір шукаємо після await: за цей час Hikka могла перемалювати сторінку
  if (!at) return null;
  const host = document.createElement(name);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  const container = document.createElement('div');
  shadow.append(style, container);
  // Оверлей (читалка): хост нульового розміру з z-index, вміст — fixed на все вікно.
  if (modal !== undefined) {
    Object.assign(host.style, {
      zIndex: String(modal),
      overflow: 'visible',
      position: 'relative',
      width: '0',
      height: '0',
      display: 'block',
    });
    Object.assign(container.style, { position: 'fixed', inset: '0' });
  }
  const { anchor, append } = at;
  if (append === 'first') anchor.prepend(host);
  else if (append === 'last') anchor.append(host);
  else if (append === 'before') anchor.before(host);
  else anchor.after(host);
  const root = createRoot(container);
  let alive = true;
  return {
    host,
    root,
    remove: () => {
      if (!alive) return;
      alive = false;
      root.unmount();
      host.remove();
    },
  };
}

/** React-дерево з темою в нашому Shadow DOM біля якоря. */
async function mountTree(name: string, place: () => Place | null, node: ReactNode, modal?: number) {
  const ui = await shadowUi(name, place, modal);
  ui?.root.render(createElement(ThemeRoot, null, node));
  return ui;
}

interface InlineFeature {
  /** Ім'я тегу хоста Shadow DOM — завжди з префіксом hikka-plus-, щоб не зіткнутися з іншими розширеннями. */
  name: `hikka-plus-${string}`;
  shouldMount: () => boolean;
  /** Кандидати якорів по черзі: перший знайдений — використовується. */
  anchors: { selector: string; append: 'first' | 'last' | 'before' | 'after' }[];
  render: () => ReactNode;
}

interface Mounted {
  host: HTMLElement;
  remove: () => void;
}

/**
 * Монтує вбудовані блоки й стежить, щоб вони жили на сторінці:
 * Hikka — це SPA на Next.js, React сайту може перемалювати DOM і прибрати наш блок.
 */
export class Mounter {
  private mounted = new Map<string, Mounted>();
  private pending = new Set<string>();
  private scheduled = false;

  constructor(
    private ctx: ContentScriptContext,
    private features: InlineFeature[],
  ) {}

  start() {
    this.reconcile();
    const off = onBodyMutations(() => this.schedule());
    this.ctx.onInvalidated(() => {
      off();
      for (const m of this.mounted.values()) m.remove();
      this.mounted.clear();
    });
  }

  schedule() {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.reconcile();
    });
  }

  private reconcile() {
    for (const f of this.features) {
      const m = this.mounted.get(f.name);
      const want = f.shouldMount();
      if (m && (!want || !m.host.isConnected)) {
        m.remove();
        this.mounted.delete(f.name);
      }
      if (want && !this.mounted.has(f.name) && !this.pending.has(f.name)) void this.mount(f);
    }
  }

  private async mount(f: InlineFeature) {
    if (!f.anchors.some((a) => document.querySelector(a.selector))) return;
    this.pending.add(f.name);
    try {
      const place = () => {
        for (const a of f.anchors) {
          const el = document.querySelector(a.selector);
          if (el) return { anchor: el, append: a.append };
        }
        return null;
      };
      const ui = await mountTree(f.name, place, f.render());
      if (ui) this.mounted.set(f.name, { host: ui.host, remove: ui.remove });
    } finally {
      this.pending.delete(f.name);
    }
  }
}

/** Плаваючий елемент поверх сторінки без затемнення (плашка «Що нового»): позицію задає сам компонент (position: fixed). */
export async function mountFloating(ctx: ContentScriptContext, name: `hikka-plus-${string}`, node: ReactNode) {
  const ui = await mountTree(name, () => ({ anchor: document.body, append: 'last' }), node);
  if (ui) ctx.onInvalidated(ui.remove);
  return () => ui?.remove();
}

/** Оверлей поверх сторінки (читалка). */
export async function mountOverlay(ctx: ContentScriptContext, node: ReactNode) {
  const ui = await mountTree('hikka-plus-reader', () => ({ anchor: document.body, append: 'last' }), node, 2147483000);
  if (ui) ctx.onInvalidated(ui.remove);
  return () => ui?.remove();
}
