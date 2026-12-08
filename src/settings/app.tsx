/**
 * Вікно налаштувань Hikka Plus: по іконці розширення (popup) і окремою вкладкою (options).
 * Тут — лише оболонка: бічне меню (nav.tsx), розділ з #hash, шапка й підвал. Кожен розділ — свій модуль у sections/
 * (Головна, Джерела, Hikka, Читалка, Плеєр, Дані). Компоненти — ті самі, що на сайті (ui/kit).
 */
import { browser } from '#imports';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { IconBook, IconData, IconExternal, IconHome, IconLayers, IconPlay, IconUser } from '../ui/icons';
import { Button, InfoHintsProvider } from '../ui/kit';
import type { Section, SettingsMode } from './types';
import { PANEL_ID, SideNav, tabId, type NavItem } from './nav';
import { revealSetting, SearchField, SearchResults, useSettingsSearch } from './search';
import type { SearchEntry } from './search-index';
import HomeSection from './sections/home';

/** Репозиторій розширення: посилання, версія й розробник у вікні налаштувань. */
const REPO_URL = 'https://github.com/M0npet/hikka-plus';

const SECTIONS: NavItem<Section>[] = [
  { id: 'home', label: 'Головна', Icon: IconHome },
  { id: 'sources', label: 'Джерела', Icon: IconLayers },
  { id: 'hikka', label: 'Hikka', Icon: IconUser },
  { id: 'reader', label: 'Читалка', Icon: IconBook },
  { id: 'player', label: 'Плеєр', Icon: IconPlay },
  { id: 'data', label: 'Дані', Icon: IconData },
];

/**
 * Розділи, крім «Головної», — окремими чанками: вікно по іконці відкривається з оболонкою й «Головною», решта
 * довантажується після першого кадру (`preloadSections`), тож перемикання лишається миттєвим.
 */
type SectionView = ComponentType<{ mode: SettingsMode }>;
const LOADERS = {
  sources: () => import('./sections/sources'),
  hikka: () => import('./sections/hikka'),
  reader: () => import('./sections/reader'),
  player: () => import('./sections/player'),
  data: () => import('./sections/data'),
} satisfies Record<Exclude<Section, 'home'>, () => Promise<{ default: SectionView }>>;
const LAZY: Record<keyof typeof LOADERS, SectionView> = {
  sources: lazy(LOADERS.sources),
  hikka: lazy(LOADERS.hikka),
  reader: lazy(LOADERS.reader),
  player: lazy(LOADERS.player),
  data: lazy(LOADERS.data),
};
const preloadSections = () => {
  for (const load of Object.values(LOADERS)) void load();
};

function SectionView({ section, mode }: { section: Section; mode: SettingsMode }) {
  if (section === 'home') return <HomeSection mode={mode} />;
  const View = LAZY[section];
  return (
    <Suspense fallback={null}>
      <View mode={mode} />
    </Suspense>
  );
}

const sectionLabel = (s: Section) => SECTIONS.find((x) => x.id === s)?.label ?? s;

/** Розділ з адреси: `options.html#player` відкривають фон, hikka.io і popup. */
const sectionFromHash = (): Section => {
  const h = location.hash.slice(1);
  return SECTIONS.find((s) => s.id === h)?.id ?? 'home';
};

function useSection(): [Section, (s: Section) => void] {
  const [section, setSection] = useState(sectionFromHash);
  useEffect(() => {
    const on = () => setSection(sectionFromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const go = (s: Section) => {
    setSection(s);
    // replaceState — щоб «Назад» у вкладці не гортав розділи, а F5 лишав той самий розділ.
    history.replaceState(null, '', `#${s}`);
  };
  return [section, go];
}

function Footer({ version }: { version: string }) {
  return (
    <p className="hp-xs hp-muted hp-set__foot">
      Hikka Plus v{version} · розробник M0npet ·{' '}
      <a className="hp-link" href={REPO_URL} target="_blank" rel="noreferrer noopener">
        GitHub
      </a>{' '}
      ·{' '}
      <a className="hp-link" href={`${REPO_URL}/blob/main/PRIVACY.md`} target="_blank" rel="noreferrer noopener">
        Політика приватності
      </a>
      <br />
      Неофіційне розширення для hikka.io. Не пов'язане з командою Hikka.
    </p>
  );
}

export function SettingsApp({ mode }: { mode: SettingsMode }) {
  const [section, setSection] = useSection();
  const [query, setQuery] = useState('');
  const results = useSettingsSearch(query, sectionLabel);
  const mainRef = useRef<HTMLElement>(null);
  const pick = (e: SearchEntry) => {
    setQuery('');
    setSection(e.s);
    const root = mainRef.current?.getRootNode();
    if (root instanceof ShadowRoot || root instanceof Document) revealSetting(root, e);
  };
  const searching = query.trim() !== '';
  useEffect(() => {
    const t = setTimeout(preloadSections, 400);
    return () => clearTimeout(t);
  }, []);
  const version = browser.runtime.getManifest().version;
  const popup = mode === 'popup';
  const brand = (
    <div className="hp-set__brand">
      Hikka Plus <span className="hp-xs hp-muted">v{version}</span>
    </div>
  );

  return (
    <InfoHintsProvider value>
      <div className={`hp-set hp-set--${mode}`}>
        <SideNav
          items={SECTIONS}
          value={section}
          onChange={setSection}
          compact={popup}
          head={popup ? null : brand}
          foot={popup ? null : <Footer version={version} />}
        />
        <main className="hp-set__main" ref={mainRef}>
          {popup && (
            <div className="hp-set__top">
              {brand}
              <Button
                variant="ghost"
                size="sm"
                title="Відкрити налаштування в окремій вкладці"
                onClick={() => {
                  void browser.tabs.create({ url: `${browser.runtime.getURL('/options.html')}#${section}` });
                  window.close();
                }}
              >
                <IconExternal />У вкладці
              </Button>
            </div>
          )}
          <SearchField value={query} onChange={setQuery} onEnter={() => results?.[0] && pick(results[0])} />
          {searching && <SearchResults results={results} query={query} sectionLabel={sectionLabel} onPick={pick} />}
          <div
            className="hp-set__body"
            hidden={searching}
            role="tabpanel"
            id={PANEL_ID}
            aria-labelledby={tabId(section)}
          >
            <SectionView section={section} mode={mode} />
          </div>
          <Footer version={version} />
        </main>
      </div>
    </InfoHintsProvider>
  );
}
