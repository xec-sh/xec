import type { LumenSidebarItem, LumenPageLayoutProps } from '@omnitron-dev/lumen';

import React from 'react';
import { Link, Button } from '@omnitron-dev/prism/ui';
import { PortalIslandHost } from '@omnitron-dev/lumen-ui/runtime';
import { staticPageLinkProps } from '@omnitron-dev/lumen-ui/layout';
import { PrismProvider, PrismThemeScript } from '@omnitron-dev/prism/core';
import { DocLayout, LumenFooter, DocPagination, DocSectionNav } from '@omnitron-dev/lumen-ui';
import { type DocSidebarItem, useDocSidebarPrepaint } from '@omnitron-dev/prism/components/doc-layout';

import { Home } from './home.tsx';
import { xecTheme } from './theme.ts';
import { LocaleSelector } from './locale-selector.tsx';
import { SearchTrigger, ThemeSelector } from './controls.tsx';
import { corpusIndex, alternateRoutes } from './translations.ts';
import {
  buildSidebar,
  MainNavigation,
  MobileNavigation,
  type ManualEntry,
  StaticManualStyles,
  StaticLocaleNavigation,
} from './navigation.tsx';
import {
  pageHref,
  LOCALE_INFO,
  SITE_STRINGS,
  resolveLocale,
  localizeRoute,
  localeFromRoute,
  type SiteLocale,
  DOCUMENT_STRINGS,
  SUPPORTED_LOCALES,
} from './i18n.ts';

// Keep the desktop tree outside React portals. Its links and disclosures remain
// the same DOM nodes, including any that the reader used while the client loaded.
function ManualIndex({
  items,
  activeId,
  title,
  locale,
}: {
  items: DocSidebarItem[];
  activeId: string;
  title: string;
  locale: SiteLocale;
}) {
  const prepaint = useDocSidebarPrepaint({ title, firstItem: items[0]?.id });
  function rows(entries: DocSidebarItem[]): React.ReactNode {
    return entries.map(({ id, label, children, href }) => {
      if (children && !href) {
        return (
          <details key={id} open>
            <summary>{label}</summary>
            {rows(children)}
          </details>
        );
      }
      if (!href || children) throw new Error('Expected a manual grouping or a page link: ' + label);
      const link = staticPageLinkProps(href, activeId === id ? 'page' : undefined, {
        trailingSlash: 'ignore',
        fallback: 'link',
      });
      return (
        <a {...link} key={id}>
          {label}
        </a>
      );
    });
  }
  return (
    <nav {...prepaint} id="xec-manual" aria-label={SITE_STRINGS[locale].docSectionsAria}>
      <strong>{title}</strong>
      {rows(items)}
    </nav>
  );
}

export function SiteLayout({ children, document: doc, documents, config }: LumenPageLayoutProps) {
  if (!doc.routePath) throw new Error(`Page document has no public route: ${doc.id}`);
  const locale = resolveLocale(doc.locale ?? localeFromRoute(doc.routePath));
  const strings = SITE_STRINGS[locale];
  const docStrings = DOCUMENT_STRINGS[locale];
  const { byId, byRoute } = corpusIndex(documents);

  const hrefs = alternateRoutes(doc, documents);
  for (const loc of SUPPORTED_LOCALES) {
    if (hrefs[loc] !== localizeRoute(doc.routePath, loc)) throw new Error('Inconsistent alternate for ' + doc.path);
    hrefs[loc] = pageHref(hrefs[loc]);
  }

  const sidebarKey = locale === 'en' ? 'docs' : `${locale}-docs`;
  const items = config.sidebars[sidebarKey] ?? [];
  const manual = buildSidebar(items as unknown as ManualEntry[], locale);

  const flatten = (entries: LumenSidebarItem[]): string[] =>
    entries.flatMap((item) =>
      item.type === 'doc'
        ? [item.id]
        : item.type === 'category'
          ? [...(item.href && byRoute.get(item.href) ? [byRoute.get(item.href)!.id] : []), ...flatten(item.items)]
          : []
    );

  const ordered = [...new Set(flatten(items))].map((id) => byId.get(id));
  const index = ordered.findIndex((item) => item?.id === doc.id);
  const docPrefix = locale === 'en' ? '' : `${locale}/`;
  const expectedBareId = docPrefix && doc.id.startsWith(docPrefix) ? doc.id.slice(docPrefix.length) : doc.id;
  const expectedRoute = localizeRoute('/docs/' + expectedBareId.replace(/\/index$/, ''), locale);
  if (index >= 0 && doc.routePath !== expectedRoute) {
    throw new Error(
      `Sidebar route does not match the generated page: ${doc.id} (${doc.routePath} !== ${expectedRoute})`
    );
  }

  const adjacent = (item: typeof doc | undefined) =>
    item?.routePath ? { href: pageHref(item.routePath), label: item.title } : undefined;

  const activeHref = pageHref(doc.routePath);
  const sidebarProps = { activeId: activeHref, title: strings.manualTitle, locale };
  const headings = (doc.headers ?? [])
    .filter((item) => item.depth === 2 || item.depth === 3)
    .map((item) => ({ ...item, level: item.depth }));
  const home = doc.frontmatter?.layout === 'home';
  const page = doc.id.startsWith('page:');

  const siteUrl = config.url?.replace(/\/$/, '') ?? 'https://xec.sh';
  const alternateUrl = (path: string) => siteUrl + path;
  const l = (route: string) => pageHref(localizeRoute(route, locale));
  const homeHref = pageHref(localizeRoute('/', locale));

  return (
    <PrismProvider modeStorageKey="xec-theme" themeOverrides={xecTheme}>
      <link rel="icon" href="/img/favicon.svg" type="image/svg+xml" />
      <meta property="og:site_name" content="Xec" />
      <meta property="og:url" content={alternateUrl(hrefs[locale])} />
      {SUPPORTED_LOCALES.map((loc: SiteLocale) => (
        <link key={loc} rel="alternate" hrefLang={LOCALE_INFO[loc].hrefLang} href={alternateUrl(hrefs[loc])} />
      ))}
      <link rel="alternate" hrefLang="x-default" href={alternateUrl(hrefs.en)} />
      {/* Wait for the sidebar and the start of the article, never its full contents or scripts. */}
      {!home && <link rel="expect" href="#xec-main-start" blocking="render" />}
      <PrismThemeScript modeStorageKey="xec-theme" />
      <div className="xec-site" data-locale={locale}>
        <a className="skip-link" href="#main-content">
          {docStrings.skipToContent}
        </a>
        <header className="site-header">
          <a
            className="brand"
            aria-label={docStrings.homeAria}
            {...staticPageLinkProps(homeHref, activeHref === homeHref ? 'page' : undefined, {
              trailingSlash: 'ignore',
              fallback: 'label',
            })}
          >
            <span>
              xec<span className="brand-period">.</span>
            </span>
          </a>
          <MainNavigation currentPath={doc.routePath} locale={locale} />
          <div className="header-actions">
            <PortalIslandHost
              islandId="site-locale"
              component="LocaleSelector"
              hydrate="load"
              props={{ locale, currentPath: doc.routePath }}
            >
              <LocaleSelector locale={locale} currentPath={doc.routePath} disabled />
            </PortalIslandHost>
            <PortalIslandHost islandId="search" component="SearchTrigger" hydrate="load" props={{ locale }}>
              <SearchTrigger locale={locale} />
            </PortalIslandHost>
            <PortalIslandHost islandId="theme" component="ThemeSelector" hydrate="load" props={{ locale }}>
              <ThemeSelector preview locale={locale} />
            </PortalIslandHost>
            <Button
              className="source-link"
              component="a"
              href="https://github.com/xec-sh/xec"
              target="_blank"
              rel="noopener noreferrer"
              size="small"
            >
              GitHub ↗
            </Button>
          </div>
          <div className="mobile-nav">
            <PortalIslandHost
              islandId="main-navigation"
              component="MobileNavigation"
              hydrate="load"
              props={{
                activeId: activeHref,
                title: strings.mobileNavTitle,
                label: strings.openNav,
                locale,
                currentPath: doc.routePath,
                iconOnly: true,
                showLocales: true,
              }}
            >
              <MobileNavigation
                activeId={activeHref}
                title={strings.mobileNavTitle}
                label={strings.openNav}
                locale={locale}
                currentPath={doc.routePath}
                iconOnly
                showLocales
                disabled
              />
            </PortalIslandHost>
          </div>
        </header>
        <noscript>
          <style>{`
            .mobile-nav, .header-actions button { display: none; }
            @media (max-width: 900px) {
              .site-header { height: auto; padding-block: 12px; flex-wrap: wrap; position: static; gap: 8px; }
              .site-header .main-navigation { display: flex; flex-wrap: wrap; flex-basis: 100%; order: 1; }
            }
          `}</style>
          <StaticManualStyles />
          <StaticLocaleNavigation locale={locale} hrefs={hrefs} />
        </noscript>
        {home ? (
          <Home locale={locale} />
        ) : (
          <>
            <div className="document-context">
              <Link href={l('/docs/introduction')}>{docStrings.documentationLabel}</Link>
              <span>/</span>
              <strong>{doc.title}</strong>
            </div>
            {!page && (
              <div className="mobile-document-nav">
                <PortalIslandHost
                  islandId="section-navigation"
                  component="MobileManual"
                  hydrate="load"
                  props={{ ...sidebarProps, label: strings.browseDocs }}
                >
                  <MobileNavigation {...sidebarProps} items={manual} label={strings.browseDocs} disabled />
                </PortalIslandHost>
              </div>
            )}
            <DocLayout
              sidebar={!page && <ManualIndex {...sidebarProps} items={manual} />}
              sectionNav={
                headings.length > 0 && (
                  <>
                    <p className="sidebar-label">{docStrings.onThisPage}</p>
                    <PortalIslandHost
                      islandId="page-sections"
                      component="DocSectionNav"
                      hydrate="load"
                      props={{ headings, ariaLabel: docStrings.tocAria }}
                    >
                      <DocSectionNav headings={headings} ariaLabel={docStrings.tocAria} />
                    </PortalIslandHost>
                    <div className="page-tools">
                      <Link href={`${doc.routePath}.md`} target="_blank" rel="noopener noreferrer">
                        {docStrings.readMarkdown}
                      </Link>
                      <Link href="/llms.txt" target="_blank" rel="noopener noreferrer">
                        {docStrings.agentIndex}
                      </Link>
                    </div>
                  </>
                )
              }
            >
              <div id="main-content" tabIndex={-1}>
                <span id="xec-main-start" hidden />
                {children}
              </div>
              {index >= 0 && (
                <DocPagination
                  prev={adjacent(ordered[index - 1])}
                  next={adjacent(ordered[index + 1])}
                  labels={{
                    navigation: docStrings.paginationAria,
                    previous: docStrings.previous,
                    next: docStrings.next,
                  }}
                />
              )}
            </DocLayout>
          </>
        )}
        <LumenFooter
          copyright={docStrings.footerCopyright}
          columns={[
            {
              title: docStrings.footerStart,
              items: [
                { label: docStrings.footerInstall, href: l('/docs/introduction/installation') },
                { label: docStrings.footerQuickStart, href: l('/docs/introduction/quick-start') },
                { label: docStrings.footerWorkflow, href: l('/docs/introduction/when-to-use') },
              ],
            },
            {
              title: docStrings.footerBuild,
              items: [
                { label: docStrings.footerEngine, href: l('/docs/core/execution-engine/overview') },
                { label: docStrings.footerCommands, href: l('/docs/commands/custom/creating-commands') },
                { label: docStrings.footerKit, href: l('/docs/kit') },
              ],
            },
            {
              title: docStrings.footerConnect,
              items: [
                { label: 'GitHub ↗', href: 'https://github.com/xec-sh/xec', external: true },
                { label: docStrings.footerPackages, href: l('/docs/introduction/installation#package-overview') },
                { label: 'Lumen ↗', href: 'https://omnitron.dev/docs/lumen/overview', external: true },
              ],
            },
          ]}
        />
        <div className="site-colophon">
          <span>{docStrings.colophonLeft}</span>
          <span>
            {docStrings.colophonRightPrefix}
            <Link href="https://omnitron.dev/" target="_blank" rel="noopener noreferrer">
              Lumen + Prism
            </Link>
            {docStrings.colophonRightSuffix}
          </span>
        </div>
        <div id="xec-interactive-root" />
      </div>
    </PrismProvider>
  );
}
