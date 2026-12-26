import { join } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';

export interface VerifyStaticSiteOptions {
  output: string;
  origin: string;
  baseline: readonly { route: string; anchors: readonly string[] }[];
  requiredFiles: readonly string[];
  signal?: AbortSignal;
}

function pageRoute(path: string): string {
  return path.replace(/\.html$/, '').replace(/\/index$/, '') || '/';
}

/** Check rendered HTML, original sections and local resources without fetching external URLs. */
export function verifyStaticSite({ output, origin, baseline, requiredFiles, signal }: VerifyStaticSiteOptions) {
  signal?.throwIfAborted();
  const site = new URL(origin);
  if (!['http:', 'https:'].includes(site.protocol) || site.href !== site.origin + '/') {
    throw new Error('Invalid site origin: ' + origin);
  }
  const failures: string[] = [];
  const pages = new Map<string, { ids: Set<string>; references: string[] }>();
  const files = new Set<string>();
  let anchors = 0;
  let links = 0;

  function collect(dir: string, prefix: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      signal?.throwIfAborted();
      const file = join(dir, entry.name);
      const path = prefix + '/' + entry.name;
      if (entry.isDirectory()) collect(file, path);
      if (!entry.isFile()) continue;
      files.add(path);
      if (!path.endsWith('.html')) continue;
      const route = pageRoute(path);
      if (pages.has(route)) failures.push('Multiple outputs for ' + route);
      const ids = new Set<string>();
      const references: string[] = [];
      // Parse each document once and retain only its rendered attributes.
      const nodes: DefaultTreeAdapterTypes.Node[] = [parse(readFileSync(file, 'utf8'))];
      for (const node of nodes) {
        if ('childNodes' in node) for (const child of node.childNodes) nodes.push(child);
        if (!('attrs' in node)) continue;
        for (const { name, value } of node.attrs) {
          if (name === 'id') {
            if (ids.has(value)) failures.push(route + ': duplicate id ' + value);
            ids.add(value);
          } else if ((name === 'href' || name === 'src') && value) references.push(value);
        }
      }
      pages.set(route, { ids, references });
    }
  }
  collect(output, '');

  const originals = new Set<string>();
  for (const { route, anchors: sections } of baseline) {
    signal?.throwIfAborted();
    if (originals.has(route)) failures.push('Duplicate baseline route: ' + route);
    originals.add(route);
    if (new Set(sections).size !== sections.length) failures.push('Duplicate baseline anchor: ' + route);
    const page = pages.get(route);
    if (!page) {
      failures.push('Missing original route: ' + route);
      continue;
    }
    for (const section of sections) {
      anchors++;
      if (!page.ids.has(section)) failures.push('Missing original section: ' + route + '#' + section);
    }
  }

  for (const [route, { references }] of pages) {
    signal?.throwIfAborted();
    for (const raw of references) {
      try {
        const url = new URL(raw, site.origin + route);
        if (url.origin !== site.origin) continue;
        links++;
        const path = decodeURIComponent(url.pathname).replace(/\/$/, '') || '/';
        const page = pages.get(pageRoute(path));
        if (page) {
          if (url.hash && !page.ids.has(decodeURIComponent(url.hash.slice(1)))) {
            failures.push(route + ': missing anchor ' + raw);
          }
        } else if (!files.has(path)) failures.push(route + ': missing link or asset ' + raw);
      } catch {
        failures.push(route + ': invalid URL ' + raw);
      }
    }
  }
  for (const file of requiredFiles) {
    if (!files.has(file)) failures.push('Missing site artifact: ' + file);
  }
  if (failures.length) throw new Error('Website route verification failed\n' + failures.join('\n'));
  return { routes: [...pages.keys()].sort(), anchors, links };
}
