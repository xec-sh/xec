import type { BigIntStats } from 'node:fs';

import { join } from 'node:path';
import { constants } from 'node:fs';
import { isUtf8 } from 'node:buffer';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { open, lstat, readdir, readlink, realpath } from 'node:fs/promises';

const MAX_ENTRIES = 1_000_000;
const MAX_PATH = 4095;
const MAX_DEPTH = 128;
const MAX_LINKS = 40;

type Entry = { identity: string } & ({ type: 'd' | 'f' } | { type: 'l'; target: string });

/** Locate the packaged Linux helper for the destination architecture on the controller. */
export function linuxTreeVerifierPath(arch: 'x64' | 'arm64'): string {
  if (arch !== 'x64' && arch !== 'arm64') throw new TypeError('Unsupported Linux tree verifier architecture');
  return fileURLToPath(new URL(`./verify-tree-${arch}`, import.meta.url));
}

// Atime can change because of this walk. Keep a compact snapshot of the other
// identity and change fields for a second pass over every name.
function identity(stat: BigIntStats): string {
  return [stat.dev, stat.ino, stat.mode, stat.uid, stat.gid, stat.nlink, stat.size, stat.mtimeNs, stat.ctimeNs].join(
    ':'
  );
}

function unchanged(expected: string, actual: BigIntStats): void {
  if (identity(actual) !== expected) throw new Error('Linux tree changed during verification');
}

function parent(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')));
}

// Resolve against the captured names, including components before ".." and a
// trailing slash. Lexical normalization would hide an intermediate escape or
// traversal through a regular file. Each expansion starts at the link's parent.
function checkLink(entries: Map<string, Entry>, path: string, target: string): void {
  let directory = parent(path);
  let links = 1;
  const pending = target.split('/').reverse();
  while (pending.length) {
    const part = pending.pop();
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!directory) throw new Error('Linux tree symlink escapes its root');
      directory = parent(directory);
      continue;
    }
    const next = directory ? `${directory}/${part}` : part;
    const entry = entries.get(next);
    if (!entry) throw new Error('Dangling Linux tree symlink');
    if (entry.type === 'l') {
      if (++links > MAX_LINKS) throw new Error('Too many Linux tree symlink expansions');
      pending.push(...entry.target.split('/').reverse());
    } else {
      if (pending.length && entry.type !== 'd') throw new Error('Linux tree symlink traverses a non-directory');
      directory = next;
    }
  }
}

async function hashFile(
  path: string,
  expected: string,
  size: number,
  buffer: Buffer,
  signal?: AbortSignal
): Promise<string> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    unchanged(expected, await file.stat({ bigint: true }));
    const hash = createHash('sha256');
    let count = 0;
    for (;;) {
      signal?.throwIfAborted();
      const { bytesRead } = await file.read(buffer, 0, buffer.length, null);
      if (!bytesRead) break;
      count += bytesRead;
      if (count > size) throw new Error('Linux tree file grew while reading');
      hash.update(buffer.subarray(0, bytesRead));
    }
    if (count !== size) throw new Error('Incomplete Linux tree file read');
    unchanged(expected, await file.stat({ bigint: true }));
    return hash.digest('hex');
  } finally {
    await file.close();
  }
}

/**
 * Describe a quiescent, caller-owned physical tree on a trusted macOS or Linux
 * controller. Supply the absolute canonical root. The digest projects ownership
 * to root:root and symlink permissions to 0777 on the destination. Counts include
 * the root and only regular file bytes. An invalid, changed or cancelled walk
 * rejects without returning a partial description.
 */
export async function describeLinuxTree(
  root: string,
  signal?: AbortSignal
): Promise<{ schema: 1; sha256: string; entries: number; bytes: number }> {
  signal?.throwIfAborted();
  if ((process.platform !== 'darwin' && process.platform !== 'linux') || !process.geteuid)
    throw new Error('A macOS or Linux controller is required');
  if (typeof root !== 'string' || !root.startsWith('/') || Buffer.from(root).toString() !== root)
    throw new TypeError('Expected an absolute UTF-8 Linux tree root');
  const physicalRoot = Buffer.from(root);
  if (!(await realpath(root, { encoding: 'buffer' })).equals(physicalRoot))
    throw new Error('Linux tree root must be a physical canonical path');

  const uid = BigInt(process.geteuid());
  const first = await lstat(root, { bigint: true });
  if (!first.isDirectory()) throw new Error('Linux tree root must be a directory');
  const entries = new Map<string, Entry>();
  const buffer = Buffer.allocUnsafe(128 * 1024);
  const digest = createHash('sha256').update('xec-linux-tree-v1\0');
  let bytes = 0;

  async function visit(relative: string, depth: number): Promise<void> {
    signal?.throwIfAborted();
    if (depth > MAX_DEPTH || Buffer.byteLength(relative) > MAX_PATH || entries.size >= MAX_ENTRIES)
      throw new Error('Linux tree exceeds entry, path or depth limit');
    const path = join(root, relative);
    const stat = relative ? await lstat(path, { bigint: true }) : first;
    const expected = identity(stat);
    const type = stat.isDirectory() ? 'd' : stat.isFile() ? 'f' : stat.isSymbolicLink() ? 'l' : undefined;
    if (!type) throw new Error('Special files are forbidden in a Linux tree');
    if (stat.dev !== first.dev || stat.uid !== uid) throw new Error('Linux tree device or owner mismatch');
    if (type !== 'd' && stat.nlink !== 1n) throw new Error('Hard links are forbidden in a Linux tree');
    if ((stat.mode & 0o7000n) !== 0n || (type !== 'l' && (stat.mode & 0o022n) !== 0n))
      throw new Error('Unsafe Linux tree permissions');

    const mode = type === 'l' ? '777' : (stat.mode & 0o777n).toString(8);
    digest.update([type, relative, mode, '0', '0', ''].join('\0'));
    if (type === 'd') {
      entries.set(relative, { identity: expected, type });
      const directory = await open(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      try {
        unchanged(expected, await directory.stat({ bigint: true }));
        const names = await readdir(path, { encoding: 'buffer' });
        if (names.length > MAX_ENTRIES - entries.size) throw new Error('Linux tree exceeds entry limit');
        for (const name of names.sort(Buffer.compare)) {
          if (!isUtf8(name)) throw new Error('Invalid UTF-8 Linux tree name');
          const child = name.toString();
          await visit(relative ? `${relative}/${child}` : child, depth + 1);
        }
        unchanged(expected, await directory.stat({ bigint: true }));
      } finally {
        await directory.close();
      }
    } else if (type === 'f') {
      if (stat.size < 0n || stat.size > BigInt(Number.MAX_SAFE_INTEGER - bytes))
        throw new Error('Linux tree file bytes exceed safe integer range');
      const size = Number(stat.size);
      const hash = await hashFile(path, expected, size, buffer, signal);
      digest.update(`${size}\0${hash}\0`);
      bytes += size;
      entries.set(relative, { identity: expected, type });
    } else {
      const raw = await readlink(path, { encoding: 'buffer' });
      if (!raw.length || raw.length > MAX_PATH || !isUtf8(raw))
        throw new Error('Expected a relative UTF-8 Linux tree symlink');
      const target = raw.toString();
      if (target.startsWith('/')) throw new Error('Absolute Linux tree symlink');
      digest.update(raw).update('\0');
      entries.set(relative, { identity: expected, type, target });
    }
    unchanged(expected, await lstat(path, { bigint: true }));
  }

  await visit('', 0);
  // Recheck children before parents so a late name replacement also changes
  // the containing directory's stamp. Validate links against this same tree.
  for (const relative of [...entries.keys()].reverse()) {
    signal?.throwIfAborted();
    const entry = entries.get(relative)!;
    if (entry.type === 'l') checkLink(entries, relative, entry.target);
    unchanged(entry.identity, await lstat(join(root, relative), { bigint: true }));
  }
  if (!(await realpath(root, { encoding: 'buffer' })).equals(physicalRoot))
    throw new Error('Linux tree root changed during verification');
  signal?.throwIfAborted();
  return { schema: 1, sha256: digest.digest('hex'), entries: entries.size, bytes };
}
