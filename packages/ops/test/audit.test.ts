import { it, vi, expect } from 'vitest';

import { auditPnpmLock } from '../src/audit.js';

const lock = 'packages:\n  tool@1.2.3: {}\n---\npackages:\n  tool@1.2.3: {}\n  "@sample/lib@2.0.1": {}\n';

it('audits each locked identity once across all pnpm documents', async () => {
  const request = vi.fn(async (_url: string, init: RequestInit) => {
    expect(JSON.parse(String(init.body)).queries).toEqual([
      { package: { name: 'tool', ecosystem: 'npm' }, version: '1.2.3' },
      { package: { name: '@sample/lib', ecosystem: 'npm' }, version: '2.0.1' },
    ]);
    expect(init.redirect).toBe('error');
    expect(init.credentials).toBe('omit');
    return Response.json({ results: [{}, {}] });
  });
  expect(await auditPnpmLock(lock, { request: request as typeof fetch })).toBe(2);
  expect(request).toHaveBeenCalledTimes(1);
});

it('fails closed on malformed inputs, incomplete coverage, advisories and cancellation', async () => {
  const request = vi.fn(async () => Response.json({ results: [{}, {}] }));
  for (const bad of ['', 'packages: {}', 'packages: {a@latest: {}}', 'packages: {123: {}}']) {
    await expect(auditPnpmLock(bad, { request })).rejects.toThrow();
  }
  await expect(auditPnpmLock(lock, { request, signal: AbortSignal.abort() })).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  for (const results of [[{}], [{}, { next_page_token: 'more' }], [{ vulns: [{ id: ' ' }] }, {}]])
    await expect(auditPnpmLock(lock, { request: async () => Response.json({ results }) })).rejects.toThrow();
  const results = [{}, { vulns: [{ id: 'GHSA-fixture' }] }];
  await expect(auditPnpmLock(lock, { request: async () => Response.json({ results }) })).rejects.toThrow('@sample/lib@2.0.1 GHSA-fixture');
});
