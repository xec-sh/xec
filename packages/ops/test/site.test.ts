import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { it, expect, afterEach, beforeEach } from 'vitest';
import { rmSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';

import { verifyStaticSite } from '../src/site.js';

const origin = 'https://docs.example';
const page = { route: '/guide', anchors: ['intro', 'a&b'] };
const contract = { origin, baseline: [page], requiredFiles: ['/assets/site.js'] };
let output: string;

function emit(path: string, html: string): void {
  const file = join(output, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

beforeEach(() => {
  output = mkdtempSync(join(tmpdir(), 'xec-site-'));
  emit('assets/site.js', '');
  emit('404.html', '<a href="/">Home</a>');
  emit('guide/index.html', '<h1 ID=intro>Guide</h1><h2 id="a&amp;b">Section</h2><a href="#a%26b">Section</a>');
});

afterEach(() => rmSync(output, { recursive: true, force: true }));

it('counts original sections, local resources and pages including 404 from rendered markup only', () => {
  emit(
    'index.html',
    [
      '<script src="./assets/site.js?rev=1">const example = \'<a href="/absent">\';</script>',
      '<!-- <img src=missing.png> --> &lt;a href="/absent"&gt;',
      '<a title=">" href="guide/index.html#intro">Guide</a>',
      '<a href="https://docs.example/guide/#a&amp;b">Entity</a>',
      '<a href="//docs.example/guide">Guide</a>',
      '<a href="https://other.example/absent">External</a><a href="mailto:hello@example.com">Email</a>',
    ].join('')
  );
  expect(verifyStaticSite({ ...contract, output })).toEqual({ routes: ['/', '/404', '/guide'], anchors: 2, links: 6 });
});

it('reports every missing page, section, artifact and duplicate contract entry together', () => {
  emit('index.html', '');
  const baseline = [page, page, { route: '/old', anchors: [] }, { route: '/', anchors: ['part', 'part'] }];
  const check = () => verifyStaticSite({ output, origin, baseline, requiredFiles: ['/absent.css', 'assets/site.js'] });
  expect(check).toThrow(
    /Duplicate baseline route: \/guide[\s\S]*Missing original route: \/old[\s\S]*Duplicate baseline anchor/
  );
  expect(check).toThrow(
    /Missing original section: \/#part[\s\S]*Missing site artifact: \/absent.css[\s\S]*Missing site artifact: assets/
  );
});

it('rejects multiple outputs for a single route and duplicate rendered IDs', () => {
  emit('guide.html', '');
  emit('index.html', '<h1 id="dup"></h1><p id=dup></p>');
  const check = () => verifyStaticSite({ ...contract, output });
  expect(check).toThrow('Multiple outputs for /guide');
  expect(check).toThrow('duplicate id dup');
});

it.each([
  ['<a href="guide.html#missing">', 'missing anchor'],
  ['<a href="//docs.example/missing">', 'missing link or asset'],
  ['<script src="/missing.js"></script>', 'missing link or asset'],
  ['<a href="https://[bad">', 'invalid URL'],
  ['<a href="/guide#%ff">', 'invalid URL'],
  ['<img src="/%ZZ">', 'invalid URL'],
])('rejects %s', (html, message) => {
  emit('index.html', html);
  expect(() => verifyStaticSite({ ...contract, output })).toThrow(message);
});

it('rejects an origin with a path and observes cancellation before scanning', () => {
  expect(() => verifyStaticSite({ ...contract, output, origin: origin + '/docs' })).toThrow('Invalid site origin');
  const signal = AbortSignal.abort(new Error('cancelled'));
  expect(() => verifyStaticSite({ ...contract, output: join(output, 'absent'), signal })).toThrow('cancelled');
});
