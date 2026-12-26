import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, process.env.LUMEN_OUT_DIR || 'build');
const origin = 'https://xec.sh';
const TRANSLATED_LOCALES = [
  'ru', 'uk', 'es', 'fr', 'de', 'ja', 'zh',
  'pt-br', 'ko', 'zh-tw', 'pl', 'it', 'tr', 'vi', 'id',
];
const locales = ['en', ...TRANSLATED_LOCALES];
const alternateLanguages = [...locales, 'x-default'];
const pages = new Map();
const localeCounts = Object.fromEntries(locales.map((locale) => [locale, 0]));
let failures = 0;
let collisions = 0;
let links = 0;

function fail(message) {
  failures++;
  console.error(message);
}

function attributes(tag) {
  const result = Object.create(null);
  for (const [, name, value, single] of tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    result[name.toLowerCase()] = value ?? single;
  }
  return result;
}

function routeFromPath(path) {
  return path.replace(/(?:\/index)?\.html$/, '').replace(/\/$/, '') || '/';
}

function localized(route, locale) {
  if (locale === 'en') return route;
  return route === '/' ? `/${locale}` : `/${locale}${route}`;
}

function detached(value) {
  return Buffer.from(value).toString();
}

function scan(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const subdirs = new Set(entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name));
  for (const item of entries) {
    const file = join(dir, item.name);
    if (item.isDirectory()) {
      scan(file);
    } else if (item.name.endsWith('.html')) {
      const stem = item.name.slice(0, -5);
      if (subdirs.has(stem) && !existsSync(join(dir, stem, 'index.html'))) {
        collisions++;
        fail(
          `Pages directory collision: ${relative(output, file)} collides with directory ${relative(output, join(dir, stem))}/ (missing index.html)`
        );
      }
      const path = relative(output, file).replace(/\\/g, '/');
      const route = routeFromPath('/' + path);
      const first = route.split('/', 2)[1];
      const locale = TRANSLATED_LOCALES.includes(first) ? first : 'en';
      const base = locale === 'en' ? route : route.slice(locale.length + 1) || '/';
      if (pages.has(route)) fail(`Duplicate route ${route}: ${pages.get(route).file} and ${file}`);
      pages.set(route, { file, locale, base });
      localeCounts[locale]++;
    }
  }
}

scan(output);

const enRequiredRoutes = [
  '/',
  '/search',
  '/404',
  '/docs/introduction',
  '/docs/introduction/quick-start',
  '/docs/introduction/installation',
  '/docs/commands/cli-reference',
  '/docs/core/execution-engine/overview',
  '/docs/ops/pipeline',
  '/docs/ops/release',
  '/docs/ssh/security',
  '/docs/kit',
  '/docs/api',
];

for (const route of enRequiredRoutes) {
  for (const locale of locales) {
    const required = localized(route, locale);
    if (!pages.has(required)) fail(`Missing required route: ${required}`);
  }
}

const requiredFiles = [
  'CNAME',
  '.nojekyll',
  'index.html',
  '404.html',
  'search/index.html',
  'llms.txt',
  'pagefind/pagefind.js',
  ...TRANSLATED_LOCALES.flatMap((loc) => [`${loc}/index.html`, `${loc}/search/index.html`, `${loc}/404.html`]),
];
for (const requiredFile of requiredFiles) {
  if (!existsSync(join(output, requiredFile))) {
    fail(`Missing build artifact file: ${requiredFile}`);
  }
}

function publicPath(route) {
  if (pages.get(route).base === '/404') return route + '.html';
  return route === '/' ? route : route + '/';
}

function checkLanguage(route, { locale, base }, html) {
  const lang = attributes(/<html\b[^>]*>/i.exec(html)?.[0] ?? '').lang;
  if (lang !== locale) fail(`${route}: html lang must be ${locale}, got ${lang ?? 'none'}`);

  const seen = new Set();
  let canonical = 0;
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';

  for (const [tag] of head.matchAll(/<link\b[^>]*>/gi)) {
    const { rel, hreflang, href } = attributes(tag);
    const relations = rel?.toLowerCase().split(/\s+/);
    if (relations?.includes('canonical')) {
      canonical++;
      if (href !== origin + publicPath(route)) fail(`${route}: incorrect canonical URL ${href}`);
    }
    if (!relations?.includes('alternate') || hreflang === undefined) continue;
    if (seen.has(hreflang)) fail(`${route}: duplicate hreflang ${hreflang}`);
    seen.add(hreflang);
    const target = hreflang === 'x-default' ? 'en' : hreflang;
    if (!locales.includes(target)) {
      fail(`${route}: unexpected hreflang ${hreflang}`);
      continue;
    }
    const expected = origin + localized(base === '/404' ? '/404.html' : base, target);
    const directory = base !== '/404' && !expected.endsWith('/');
    if (href !== expected && !(directory && href === expected + '/')) {
      fail(`${route}: hreflang ${hreflang} must point to ${expected}, got ${href}`);
    }
  }

  if (canonical !== 1) fail(`${route}: expected one canonical URL in head, got ${canonical}`);
  for (const langCode of alternateLanguages) {
    if (!seen.has(langCode)) fail(`${route}: missing hreflang ${langCode}`);
  }
}

const validRootLinks = new Set();
const crossPageAnchors = [];

function checkLinks(route, html, ids) {
  const baseUrl = origin + publicPath(route);
  for (const [, attr, value, single] of html.matchAll(/\b(href|src)=(?:"([^"]+)"|'([^']+)')/g)) {
    const raw = value ?? single;
    if (raw.startsWith('//') || /^(?:mailto|tel|data):/.test(raw)) continue;
    const reusable = raw.startsWith('/') && !raw.includes('#');
    if (reusable && validRootLinks.has(raw)) {
      links++;
      continue;
    }
    let pathname;
    let anchor;
    try {
      const url = new URL(raw.replaceAll('&amp;', '&'), baseUrl);
      if (url.origin !== origin) continue;
      pathname = decodeURIComponent(url.pathname).replace(/\/$/, '');
      anchor = decodeURIComponent(url.hash.slice(1));
    } catch {
      fail(`${route}: invalid ${attr} ${raw}`);
      continue;
    }
    links++;
    const path = routeFromPath(pathname);
    if (pages.has(path) && (!pathname.endsWith('.html') || existsSync(join(output, pathname)))) {
      if (anchor && path === route && !ids.has(anchor)) fail(`${route}: broken anchor ${raw}`);
      if (anchor && path !== route) crossPageAnchors.push({ route, path, anchor });
    } else if (!existsSync(join(output, pathname))) {
      fail(`${route}: missing ${attr} ${raw}`);
      continue;
    }
    if (reusable) validRootLinks.add(detached(raw));
  }
}

function checkPage(route, page, sourceHeadings) {
  const html = readFileSync(page.file, 'utf8');
  const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1];
  if (!description?.trim()) fail(`${route}: missing page description`);
  checkLanguage(route, page, html);

  const ids = new Set();
  const duplicates = new Set();
  for (const [, value, single] of html.matchAll(/\sid=(?:"([^"]+)"|'([^']+)')/g)) {
    const id = value ?? single;
    if (ids.has(id)) duplicates.add(id);
    ids.add(detached(id));
  }
  if (duplicates.size) fail(`${route}: duplicate ids ${[...duplicates].join(', ')}`);
  page.ids = ids;
  checkLinks(route, html, ids);

  const headings = new Set();
  for (const [tag] of html.matchAll(/<h[1-6]\b[^>]*>/gi)) {
    const { id } = attributes(tag);
    if (id) headings.add(sourceHeadings ? id : detached(id));
  }
  if (sourceHeadings) {
    for (const id of sourceHeadings) {
      if (!headings.has(id)) fail(`${route}: missing translated heading #${id} from ${page.base}`);
    }
  }
  return headings;
}

for (const [route, page] of pages) {
  if (page.locale !== 'en') continue;
  page.headings = checkPage(route, page);
  for (const locale of TRANSLATED_LOCALES) {
    const expected = localized(route, locale);
    if (!pages.has(expected)) fail(`Missing ${locale.toUpperCase()} counterpart route for ${route}: expected ${expected}`);
  }
}

for (const [route, page] of pages) {
  if (page.locale === 'en') continue;
  const source = pages.get(page.base);
  if (source?.locale !== 'en') {
    fail(`Orphan ${page.locale.toUpperCase()} route without English counterpart: ${route} (expected ${page.base})`);
  }
  checkPage(route, page, source?.headings);
}

for (const { route, path, anchor } of crossPageAnchors) {
  if (!pages.get(path)?.ids.has(anchor)) fail(`${route}: broken anchor ${path}#${anchor}`);
}

function checkTitles(locale, files) {
  const [tag] = Intl.getCanonicalLocales(locale);
  const names = files.filter((name) => name.toLowerCase().startsWith('lumen-titles.' + locale + '.'));
  if (names.length !== 1) return fail(`Expected one title index for ${locale}, got ${names.length}`);
  if (!names[0].startsWith('lumen-titles.' + tag + '.')) return fail('Expected title index tag ' + tag);
  const bytes = readFileSync(join(output, 'pagefind', names[0]));
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  if (names[0] !== `lumen-titles.${tag}.${hash}.json`) fail(`Incorrect title index hash for ${locale}`);
  const pending = new Set();
  for (const [route, page] of pages) {
    if (page.locale !== locale) continue;
    pending.add(publicPath(route));
  }
  for (const row of JSON.parse(bytes)) {
    if (!Array.isArray(row) || row.length < 2 || !row.every((item) => typeof item === 'string' && item.trim())) {
      fail(`Malformed title entry for ${locale}`);
    } else if (!pending.delete(row[0])) {
      fail(`Unexpected or duplicate title destination for ${locale}: ${row[0]}`);
    }
  }
  if (pending.size) {
    fail(`Missing ${pending.size} title destination(s) for ${locale}, including ${pending.values().next().value}`);
  }
}

try {
  const entry = readFileSync(join(output, 'pagefind', 'pagefind-entry.json'));
  const { languages } = JSON.parse(entry);
  const files = readdirSync(join(output, 'pagefind'));
  for (const [locale, count] of Object.entries(localeCounts)) {
    checkTitles(locale, files);
    const indexed = languages?.[locale]?.page_count;
    if (indexed !== count) fail(`Pagefind ${locale}: expected ${count} indexed pages, got ${indexed ?? 'none'}`);
  }
  for (const language of Object.keys(languages ?? {})) {
    if (!locales.includes(language)) fail(`Unexpected Pagefind language: ${language}`);
  }
} catch (error) {
  fail(`Cannot verify search indexes: ${error.message}`);
}

const summary = Object.entries(localeCounts)
  .map(([loc, count]) => `${count} ${loc.toUpperCase()}`)
  .join(' / ');
console.log(
  `${pages.size} generated pages (${summary}); ${collisions} Pages dir collisions; ${links} local links/assets checked`
);
if (failures) process.exitCode = 1;
