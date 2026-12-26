import '@omnitron-dev/prism/components/research/styles.css';
import './site.css';

import { DocSidebar } from '@omnitron-dev/prism/components/doc-layout';

import { createRoot } from 'react-dom/client';
import React, { useState, useEffect } from 'react';
import { LumenShell, useLumen } from '@omnitron-dev/lumen-ui/runtime';
import { LumenSearchDialog } from '@omnitron-dev/lumen-ui/search';
import { DocSectionNav, MermaidDiagram } from '@omnitron-dev/lumen-ui';
import { PrismProvider, usePrismContext } from '@omnitron-dev/prism/core';

import { xecTheme } from './theme.ts';
import { LocaleSelector } from './locale-selector.tsx';
import { loadSidebarEntries } from './sidebar-loader.ts';
import { ExecutionExplorer } from './execution-explorer.tsx';
import { SEARCH_MESSAGE_OVERRIDES } from './search-locales.ts';
import { resolveLocale, type SiteLocale, stripLocalePrefix } from './i18n.ts';
import { OpenSearch, SearchPage, SearchTrigger, ThemeSelector } from './controls.tsx';
import { buildSidebar, MobileNavigation, StaticManualStyles } from './navigation.tsx';

const islands = {
  MobileNavigation,
  LocaleSelector,
  DocSectionNav,
  MermaidDiagram,
  SearchTrigger,
  SearchPage,
  ThemeSelector,
  ExecutionExplorer,
};

type ManualProps = { activeId: string; title: string; locale?: SiteLocale };

function ManualIslands({ locale }: { locale: SiteLocale }) {
  const { registerIsland } = useLumen();
  useEffect(() => {
    if (!document.querySelector('[data-component="ManualSidebar"], [data-component="MobileManual"]')) return;
    let active = true;
    loadSidebarEntries(locale)
      .then((entries) => {
        if (!active) return;
        const items = buildSidebar(entries, locale);
        if (!items.length) throw new Error('Empty documentation sidebar');
        registerIsland('ManualSidebar', (props: ManualProps) => <DocSidebar {...props} items={items} />);
        registerIsland('MobileManual', (props: ManualProps & { label: string }) => (
          <MobileNavigation {...props} items={items} />
        ));
      })
      .catch((error) => {
        if (!active) return;
        console.warn('Keeping the server-rendered Xec manual', error);
        registerIsland('MobileManual', StaticManualStyles);
      });
    return () => { active = false; };
  }, [locale, registerIsland]);
  return null;
}

function Content({ locale }: { locale: SiteLocale }) {
  const { theme } = usePrismContext();
  const normalizedPath = location.pathname.replace(/\/$/, '') || '/';
  const searchRoute = stripLocalePrefix(normalizedPath) === '/search';
  const [searchOpen, setSearchOpen] = useState(searchRoute);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') ||
        (event.key === '/' && !target?.closest('[role="dialog"],[role="menu"],dialog,input,textarea,select,[contenteditable]'))
      ) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  return (
    <OpenSearch.Provider value={() => setSearchOpen(true)}>
      <LumenShell
        theme={theme.palette.mode}
        locale={locale}
        currentPath={location.pathname}
        islands={islands}
        disablePrismProvider
      >
        <ManualIslands locale={locale} />
        <LumenSearchDialog
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          locale={locale}
          messages={SEARCH_MESSAGE_OVERRIDES[locale]}
          pagefindLanguage={locale}
          pagefindUrl="/pagefind/pagefind.js"
          initialQuery={searchRoute ? (new URLSearchParams(location.search).get('q') ?? '').slice(0, 256) : ''}
          maxResults={12}
        />
      </LumenShell>
    </OpenSearch.Provider>
  );
}

const host = document.getElementById('xec-interactive-root');
if (host) {
  createRoot(host).render(
    <PrismProvider modeStorageKey="xec-theme" themeOverrides={xecTheme}>
      <Content locale={resolveLocale(document.documentElement.lang)} />
    </PrismProvider>
  );
}
