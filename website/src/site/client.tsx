import '@omnitron-dev/prism/components/research/styles.css';
import './site.css';

import type { DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';

import { createRoot } from 'react-dom/client';
import React, { useState, useEffect } from 'react';
import { LumenShell } from '@omnitron-dev/lumen-ui/runtime';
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
import { buildSidebar, MobileManual, ManualContext, ManualSidebar, MobileNavigation } from './navigation.tsx';

const islands = {
  ManualSidebar,
  MobileManual,
  MobileNavigation,
  LocaleSelector,
  DocSectionNav,
  MermaidDiagram,
  SearchTrigger,
  SearchPage,
  ThemeSelector,
  ExecutionExplorer,
};

function Content({ locale, manual }: { locale: SiteLocale; manual: DocSidebarItem[] }) {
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
    <ManualContext.Provider value={manual}>
      <OpenSearch.Provider value={() => setSearchOpen(true)}>
        <LumenShell
          theme={theme.palette.mode}
          locale={locale}
          currentPath={location.pathname}
          islands={islands}
          disablePrismProvider
        >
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
    </ManualContext.Provider>
  );
}

function Client({ locale, manual }: { locale: SiteLocale; manual: DocSidebarItem[] }) {
  return (
    <PrismProvider modeStorageKey="xec-theme" themeOverrides={xecTheme}>
      <Content locale={locale} manual={manual} />
    </PrismProvider>
  );
}

async function mount() {
  const host = document.getElementById('xec-interactive-root');
  if (!host) return;
  const locale = resolveLocale(document.documentElement.lang);
  const needsManual = Boolean(
    document.querySelector('[data-component="ManualSidebar"], [data-component="MobileManual"]')
  );
  const manual = needsManual ? buildSidebar(await loadSidebarEntries(locale), locale) : [];
  createRoot(host).render(<Client locale={locale} manual={manual} />);
}

void mount();
