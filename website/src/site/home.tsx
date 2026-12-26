import React from 'react';
import { renderCodeBlockHtml } from '@omnitron-dev/lumen-ast';
import { PortalIslandHost } from '@omnitron-dev/lumen-ui/runtime';
import { Link, Button, CardActionArea } from '@omnitron-dev/prism/ui';

import { ArrowIcon } from './icons.tsx';
import { HOME_COPY } from './home-locales.ts';
import { ExecutionExplorer } from './execution-explorer.tsx';
import { pageHref, localizeRoute, type SiteLocale } from './i18n.ts';
import sourceExamples from '../data/examples.json' with { type: 'json' };
import cliPackage from '../../../apps/xec/package.json' with { type: 'json' };
import corePackage from '../../../packages/core/package.json' with { type: 'json' };

if (cliPackage.version !== corePackage.version) throw new Error('Xec CLI and Core must have the same release version');

const highlightedExamples = sourceExamples.map((example) => ({
  ...example,
  html: renderCodeBlockHtml(example.code, 'typescript'),
}));

const targetRoutes = [
  '/docs/targets/local/overview',
  '/docs/targets/ssh/overview',
  '/docs/targets/docker/overview',
  '/docs/targets/kubernetes/overview',
] as const;

const principleRoutes = [
  '/docs/introduction/portable-scripts',
  '/docs/guides/advanced/error-handling',
  '/docs/guides/automation/ci-cd-pipelines',
] as const;

export function Home({ locale = 'en' }: { locale?: SiteLocale }) {
  const copy = HOME_COPY[locale];
  const href = (route: string) => pageHref(localizeRoute(route, locale));
  const examples = highlightedExamples.map((example) => {
    const translated = copy.examples[example.id as keyof typeof copy.examples];
    return {
      ...example,
      label: translated?.label ?? example.label,
      note: translated?.note ?? example.note,
      href: href(example.href),
    };
  });

  return (
    <main className="home" id="main-content" tabIndex={-1}>
      <header className="hero">
        <div className="hero-eyebrow">
          <Link
            className="release"
            href={`https://github.com/xec-sh/xec/releases/tag/v${corePackage.version}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="status-dot" aria-hidden="true" />
            {`Xec ${corePackage.version}`}
          </Link>
          <span className="hero-category">{copy.heroCategory}</span>
          <Link href={href('/docs/introduction/security-and-privacy')}>
            {copy.securityLink} <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="hero-grid">
          <div className="hero-copy">
            <h1>
              {copy.h1Line1}{' '}
              <br />
              {copy.h1Line2Prefix}
              <em>{copy.h1Line2Em}</em>
            </h1>
            <p className="hero-lead">
              {copy.heroLeadLine1}
              <br />
              {copy.heroLeadLine2}
            </p>
            <p className="hero-description">{copy.heroDescription}</p>
            <div className="hero-actions">
              <Button
                component="a"
                href={href('/docs/introduction/quick-start')}
                variant="contained"
                size="large"
                endIcon={<ArrowIcon />}
              >
                {copy.ctaStart}
              </Button>
              <Button component="a" href={href('/docs/introduction/when-to-use')} size="large">
                {copy.ctaWorkflow}
              </Button>
            </div>
            <Link
              className="install-command"
              aria-label={copy.installAria}
              href={href('/docs/introduction/installation')}
            >
              <span aria-hidden="true">$</span>
              <code>
                {`npm i -D -E @xec-sh/cli@${cliPackage.version} `}
                <span>
                  --registry=https://<wbr />
                  registry.omnitron.dev/
                </span>
              </code>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <PortalIslandHost
            islandId="execution-explorer"
            component="ExecutionExplorer"
            hydrate="load"
            props={{ examples, locale }}
          >
            <ExecutionExplorer examples={examples} locale={locale} />
          </PortalIslandHost>
        </div>
        <div className="runtime-strip">
          <span>{copy.runtimeLabel}</span>
          <b>{copy.targets[0]}</b>
          <i>/</i>
          <b>{copy.targets[1]}</b>
          <i>/</i>
          <b>{copy.targets[2]}</b>
          <i>/</i>
          <b>{copy.targets[3]}</b>
          <span className="runtime-detail">{copy.runtimeDetail}</span>
        </div>
      </header>
      <section className="home-section" aria-labelledby="workflow-title">
        <div className="section-intro">
          <p className="eyebrow">{copy.workflowEyebrow}</p>
          <h2 id="workflow-title">
            {copy.workflowTitleLine1}
            <br />
            {copy.workflowTitleLine2}
          </h2>
          <p>{copy.workflowIntro}</p>
        </div>
        <div className="workflow-grid">
          {copy.paths.map(([number, title, description, route, label]) => (
            <CardActionArea component="a" className="workflow-card" href={href(route)} key={number}>
              <div>
                <span className="card-index">{number}</span>
                <span className="eyebrow">{label}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <ArrowIcon className="card-arrow" />
            </CardActionArea>
          ))}
        </div>
      </section>
      <section className="home-section architecture-section" aria-labelledby="architecture-title">
        <div>
          <p className="eyebrow">{copy.archEyebrow}</p>
          <h2 id="architecture-title">
            {copy.archTitleLine1}
            <br />
            {copy.archTitleLine2}
          </h2>
          <p className="section-description">{copy.archDescription}</p>
          <Button component="a" href={href('/docs/introduction/architecture')} endIcon={<ArrowIcon />}>
            {copy.archCta}
          </Button>
        </div>
        <div className="architecture-map" aria-label={copy.archMapAria}>
          <Link href={href('/docs/commands/overview')}>
            <span>{copy.archLayers[0][0]}</span>
            <strong>{copy.archLayers[0][1]}</strong>
            <small>{copy.archLayers[0][2]}</small>
          </Link>
          <div className="map-connector" aria-hidden="true">
            ↓
          </div>
          <Link href={href('/docs/ops')}>
            <span>{copy.archLayers[1][0]}</span>
            <strong>{copy.archLayers[1][1]}</strong>
            <small>{copy.archLayers[1][2]}</small>
          </Link>
          <div className="map-connector" aria-hidden="true">
            ↓
          </div>
          <Link href={href('/docs/core/execution-engine/overview')}>
            <span>{copy.archLayers[2][0]}</span>
            <strong>{copy.archLayers[2][1]}</strong>
            <small>{copy.archLayers[2][2]}</small>
          </Link>
          <div className="target-grid">
            {copy.targets.map((target, index) => (
              <Link key={targetRoutes[index]} href={href(targetRoutes[index]!)}>
                {target}
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="home-section" aria-labelledby="principles-title">
        <div className="section-intro">
          <p className="eyebrow">{copy.principlesEyebrow}</p>
          <h2 id="principles-title">{copy.principlesTitle}</h2>
        </div>
        <div className="principles-grid">
          {copy.principles.map(([number, title, description, linkText], index) => (
            <article key={number}>
              <span>{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link href={href(principleRoutes[index]!)}>{linkText}</Link>
            </article>
          ))}
        </div>
      </section>
      <section className="home-closing">
        <div>
          <p className="eyebrow">{copy.closingEyebrow}</p>
          <h2>{copy.closingTitle}</h2>
          <p>{copy.closingSubtitle}</p>
        </div>
        <Button
          component="a"
          href={href('/docs/introduction/quick-start')}
          variant="outlined"
          size="large"
          endIcon={<ArrowIcon />}
        >
          {copy.closingCta}
        </Button>
      </section>
    </main>
  );
}
