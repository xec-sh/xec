import type { DocSidebarItem } from '@omnitron-dev/prism/components/doc-layout';

import React, { useState } from 'react';
import { Drawer } from '@omnitron-dev/prism/components';
import { Button, IconButton } from '@omnitron-dev/prism/ui';
import { MenuIcon, CloseIcon } from '@omnitron-dev/prism/icons';
import { DocSidebar } from '@omnitron-dev/prism/components/doc-layout';
import { staticPageLinkProps, preventCurrentPageNavigation } from '@omnitron-dev/lumen-ui/layout';

import {
  pageHref,
  LOCALE_INFO,
  SITE_STRINGS,
  localizeRoute,
  localePageHref,
  type SiteLocale,
  DOCUMENT_STRINGS,
  localeSwitchHref,
  SUPPORTED_LOCALES,
} from './i18n.ts';

const mainDestinations = [
  ['learn', '/docs/introduction'],
  ['cli', '/docs/commands/overview'],
  ['orchestrate', '/docs/ops'],
  ['kit', '/docs/kit'],
  ['reference', '/docs/commands/cli-reference'],
] as const;

type MainNavKey = (typeof mainDestinations)[number][0];

const MAIN_NAV_LABELS: Record<SiteLocale, Record<MainNavKey, string>> = {
  en: { learn: 'Learn', cli: 'Build a CLI', orchestrate: 'Orchestrate', kit: 'Terminal UI', reference: 'Reference' },
  ru: {
    learn: 'Обучение',
    cli: 'Создание CLI',
    orchestrate: 'Оркестрация',
    kit: 'Терминальный UI',
    reference: 'Справочник',
  },
  uk: {
    learn: 'Навчання',
    cli: 'Створення CLI',
    orchestrate: 'Оркестрація',
    kit: 'Термінальний UI',
    reference: 'Довідник',
  },
  es: {
    learn: 'Aprender',
    cli: 'Crear una CLI',
    orchestrate: 'Orquestar',
    kit: 'UI de terminal',
    reference: 'Referencia',
  },
  fr: {
    learn: 'Apprendre',
    cli: 'Créer une CLI',
    orchestrate: 'Orchestrer',
    kit: 'UI terminal',
    reference: 'Référence',
  },
  de: { learn: 'Lernen', cli: 'CLI bauen', orchestrate: 'Orchestrieren', kit: 'Terminal-UI', reference: 'Referenz' },
  ja: {
    learn: '学ぶ',
    cli: 'CLI を作る',
    orchestrate: 'オーケストレーション',
    kit: 'ターミナル UI',
    reference: 'リファレンス',
  },
  zh: { learn: '学习', cli: '构建 CLI', orchestrate: '编排', kit: '终端 UI', reference: '参考' },
  'pt-br': {
    learn: 'Aprender',
    cli: 'Criar uma CLI',
    orchestrate: 'Orquestrar',
    kit: 'UI de terminal',
    reference: 'Referência',
  },
  ko: { learn: '학습', cli: 'CLI 만들기', orchestrate: '오케스트레이션', kit: '터미널 UI', reference: '레퍼런스' },
  'zh-tw': { learn: '學習', cli: '建置 CLI', orchestrate: '編排', kit: '終端機 UI', reference: '參考' },
  pl: {
    learn: 'Nauka',
    cli: 'Budowa CLI',
    orchestrate: 'Orkiestracja',
    kit: 'UI terminala',
    reference: 'Dokumentacja',
  },
  it: { learn: 'Impara', cli: 'Crea una CLI', orchestrate: 'Orchestra', kit: 'UI terminale', reference: 'Riferimento' },
  tr: { learn: 'Öğren', cli: 'CLI oluştur', orchestrate: 'Orkestre et', kit: 'Terminal UI', reference: 'Başvuru' },
  vi: { learn: 'Học tập', cli: 'Tạo CLI', orchestrate: 'Điều phối', kit: 'UI dòng lệnh', reference: 'Tham chiếu' },
  id: { learn: 'Belajar', cli: 'Buat CLI', orchestrate: 'Orkestrasi', kit: 'UI Terminal', reference: 'Referensi' },
};

export function mainNavigationItems(locale: SiteLocale) {
  const labels = MAIN_NAV_LABELS[locale];
  return mainDestinations.map(([key, route]) => {
    const href = pageHref(localizeRoute(route, locale));
    return { id: href, label: labels[key], href };
  });
}

function normalizeNavPath(path?: string): string | undefined {
  if (!path) return undefined;
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

export function MainNavigation({ currentPath, locale = 'en' }: { currentPath?: string; locale?: SiteLocale }) {
  const items = mainNavigationItems(locale);
  const strings = SITE_STRINGS[locale];
  const current = normalizeNavPath(currentPath);

  return (
    <nav aria-label={strings.mainNavAria} className="main-navigation">
      {items.map((item) => (
        <Button
          key={item.id}
          component="a"
          {...staticPageLinkProps(item.href, current === normalizeNavPath(item.href) ? 'page' : undefined, {
            trailingSlash: 'ignore',
            fallback: 'label',
          })}
          variant="text"
          color="inherit"
          size="small"
        >
          {item.label}
        </Button>
      ))}
    </nav>
  );
}

export function StaticLocaleNavigation({ locale, hrefs }: { locale: SiteLocale; hrefs: Record<SiteLocale, string> }) {
  return (
    <nav className="static-locales" aria-label={SITE_STRINGS[locale].localeAria}>
      {SUPPORTED_LOCALES.map((loc) => (
        <a
          key={loc}
          {...staticPageLinkProps(hrefs[loc], locale === loc ? 'page' : undefined, { fallback: 'label' })}
          lang={loc}
          hrefLang={locale === loc ? undefined : LOCALE_INFO[loc].hrefLang}
        >
          {LOCALE_INFO[loc].nativeName}
        </a>
      ))}
    </nav>
  );
}

export function MobileNavigation({
  items,
  activeId,
  title,
  label,
  locale = 'en',
  currentPath,
  iconOnly = false,
  showLocales = false,
  disabled = false,
}: {
  items?: DocSidebarItem[];
  activeId?: string;
  title: string;
  label: string;
  locale?: SiteLocale;
  currentPath?: string;
  iconOnly?: boolean;
  showLocales?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const resolvedItems = items ?? mainNavigationItems(locale);
  const strings = SITE_STRINGS[locale];
  const trigger = {
    type: 'button' as const,
    'aria-label': label,
    'aria-haspopup': 'dialog' as const,
    'aria-expanded': open,
    disabled,
    onClick: () => setOpen(true),
  };

  return (
    <>
      {iconOnly ? (
        <IconButton {...trigger}>
          <MenuIcon />
        </IconButton>
      ) : (
        <Button {...trigger} variant="text" startIcon={<MenuIcon />}>
          {label}
        </Button>
      )}
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        closeIcon={<CloseIcon />}
        anchor="left"
        width="min(360px, 100vw)"
        PaperProps={{ role: 'dialog', 'aria-label': title, 'aria-modal': true }}
      >
        <nav aria-label={title}>
          <DocSidebar items={resolvedItems} activeId={activeId} onCurrentPageClick={() => setOpen(false)} />
          {showLocales && currentPath && (
            <div className="mobile-locale-list" aria-label={strings.localeAria}>
              <p className="mobile-locale-heading">{strings.localeAria}</p>
              {SUPPORTED_LOCALES.filter((loc) => loc !== locale).map((loc) => {
                const info = LOCALE_INFO[loc];
                const href = localePageHref(currentPath, loc);
                return (
                  <a
                    key={loc}
                    className="mobile-locale-link"
                    href={localeSwitchHref(href)}
                    lang={loc}
                    hrefLang={info.hrefLang}
                    onClick={(event) => {
                      if (loc === locale) preventCurrentPageNavigation(event, { trailingSlash: 'ignore' });
                      setOpen(false);
                    }}
                  >
                    {info.nativeName} ({info.shortLabel})
                  </a>
                );
              })}
            </div>
          )}
        </nav>
      </Drawer>
    </>
  );
}

export type ManualEntry = {
  type: string;
  label: string;
  id?: string;
  href?: string;
  items?: ManualEntry[];
};

export function buildSidebar(
  entries: readonly ManualEntry[],
  locale: SiteLocale = 'en',
  parent = 'root'
): DocSidebarItem[] {
  const overviewLabel = DOCUMENT_STRINGS[locale].overviewLabel;
  const docPrefix = locale === 'en' ? '' : `${locale}/`;

  return entries.map((entry, index) => {
    const id = `${parent}/${index}`;
    const { label, href } = entry;
    if (entry.type === 'category' && entry.items) {
      const catHref = href ? pageHref(href) : undefined;
      return {
        id,
        label,
        children: [
          ...(catHref ? [{ id: catHref, label: overviewLabel, href: catHref }] : []),
          ...buildSidebar(entry.items, locale, id),
        ],
      };
    }
    if (entry.type === 'doc' && entry.id) {
      const bareId = docPrefix && entry.id.startsWith(docPrefix) ? entry.id.slice(docPrefix.length) : entry.id;
      const route = localizeRoute('/docs/' + bareId.replace(/\/index$/, ''), locale);
      const targetHref = pageHref(route);
      return { id: targetHref, href: targetHref, label };
    }
    if (entry.type === 'link' && href) return { id, href, label };
    throw new Error('Invalid sidebar entry: ' + id);
  });
}

// Keep the existing SSR links reachable on narrow screens without a drawer.
export function StaticManualStyles() {
  return (
    <style>{`
      .mobile-document-nav { display: none; }
      @media (max-width: 900px) {
        .lumen-doc-sidebar {
          display: block;
          position: static;
          height: auto;
          max-height: 40vh;
          overflow: auto;
          padding: 12px 20px;
          border-right: none;
        }
      }
    `}</style>
  );
}
