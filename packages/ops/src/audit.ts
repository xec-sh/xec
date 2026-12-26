import semver from 'semver';
import { parseAllDocuments } from 'yaml';

type Query = { package: { ecosystem: 'npm'; name: string }; version: string };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// pnpm 12 keeps its own tools in the first document. Include every platform,
// optional dependency and development package, even when not installed here.
function dependencies(lock: string): Query[] {
  const versions = new Map<string, Query>();
  const docs = parseAllDocuments(lock);
  if (!docs.length) throw new Error('Empty pnpm lockfile');
  for (const doc of docs) {
    if (doc.errors.length) throw doc.errors[0];
    const value: unknown = doc.toJS();
    if (!record(value) || !record(value['packages']) || !Object.keys(value['packages']).length)
      throw new Error('Missing package list in pnpm lockfile');
    for (const key of Object.keys(value['packages'])) {
      const split = key.lastIndexOf('@');
      const name = key.slice(0, split);
      const version = key.slice(split + 1);
      if (split < 1 || !/^(?:@[a-zA-Z0-9._-]+\/)?[a-zA-Z0-9._-]+$/.test(name) || semver.valid(version) !== version)
        throw new Error('Cannot audit a non-registry package without an exact version');
      versions.set(key, { package: { ecosystem: 'npm', name }, version });
    }
  }
  return [...versions.values()];
}

/** Check all locked names and versions against OSV. No source, URLs or credentials are sent. */
export async function auditPnpmLock(lock: string, { request = fetch, signal }: {
  request?: typeof fetch; signal?: AbortSignal;
} = {}): Promise<number> {
  signal?.throwIfAborted();
  const queries = dependencies(lock);
  const findings = new Set<string>();
  for (let offset = 0; offset < queries.length; offset += 200) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(45_000);
    const batch = queries.slice(offset, offset + 200);
    const response = await request('https://api.osv.dev/v1/querybatch', {
      method: 'POST', credentials: 'omit', redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ queries: batch }),
    });
    if (!response.ok) throw new Error('OSV request failed with HTTP ' + response.status);
    const data: unknown = await response.json();
    if (!record(data) || !Array.isArray(data['results']) || data['results'].length !== batch.length)
      throw new Error('Incomplete OSV response');
    for (const [index, result] of data['results'].entries()) {
      if (!record(result) || result['next_page_token'] || Object.keys(result).some(key => key !== 'vulns') ||
          ('vulns' in result && !Array.isArray(result['vulns']))) throw new Error('Invalid or truncated OSV result');
      if (!Array.isArray(result['vulns'])) continue;
      for (const item of result['vulns']) {
        if (!record(item) || typeof item['id'] !== 'string' || !/^[a-zA-Z0-9_.-]+$/.test(item['id']))
          throw new Error('Invalid advisory ID');
        const q = batch[index]!;
        findings.add(q.package.name + '@' + q.version + ' ' + item['id']);
      }
    }
  }
  if (findings.size) throw new Error('OSV findings\n' + [...findings].sort().join('\n'));
  return queries.length;
}
