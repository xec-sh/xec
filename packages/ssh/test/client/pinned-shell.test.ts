import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { execFileSync } from 'node:child_process';

import createServer, { posixShell } from './ssh-server.js';
import { shellRoundTrip, PUBLIC_KEY_PATH } from './helpers.js';
import { SSHClient, sshHostFingerprint } from '../../src/client.js';

it('resolves a runnable absolute shell for both exec and PTY fixtures', () => {
  const shell = posixShell();
  expect(isAbsolute(shell)).toBe(true);
  expect(execFileSync(shell, ['-c', 'printf xec-posix-shell'], {
    encoding: 'utf8', timeout: 5000,
  })).toBe('xec-posix-shell');
});

it('uses existing SSHClient for a real pinned PTY; probes and mismatches never authenticate', async () => {
  const server = createServer();
  const clients = new Set<any>();
  let authenticationRequests = 0;
  server.on('connection', (client) => {
    clients.add(client); client.on('error', () => {}); client.on('close', () => clients.delete(client));
    client.on('authentication', () => authenticationRequests++);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const ssh = new SSHClient();
  try {
    const known = sshHostFingerprint(Buffer.from(readFileSync(PUBLIC_KEY_PATH, 'utf8').trim().split(/\s+/)[1]!, 'base64'));
    expect(await SSHClient.probeHostKey({ host: '127.0.0.1', port })).toBe(known);
    expect(authenticationRequests).toBe(0);
    await expect(ssh.connect({ host: '127.0.0.1', port, username: 'steel', password: 'password', expectedHostFingerprint: `SHA256:${'a'.repeat(43)}` })).rejects.toMatchObject({ code: 'EHOSTKEY' });
    expect(authenticationRequests).toBe(0);
    await expect(ssh.connect({ host: '127.0.0.1', port, username: 'steel', hostHash: 'sha256' } as never)).rejects.toMatchObject({ code: 'EINVAL' });
    await ssh.connect({ host: '127.0.0.1', port, username: 'steel', password: 'password', expectedHostFingerprint: known });
    const shell = await ssh.requestShell({ term: 'xterm-256color', cols: 80, rows: 24 });
    // Submit the complete program before changing the window. ConPTY can
    // redraw the input buffer during a resize and lose part of a command.
    const text = await shellRoundTrip(shell, () => {
      shell.write("printf 'xec-start-%s\\n' ready; read -r reply; printf '__xec_size__%s\\n' \"$(stty size)\"; printf 'xec-pty-%s\\n' result\r");
    }, 'xec-pty-result', {
      marker: 'xec-start-ready',
      send() {
        shell.setWindow(30, 100, 0, 0);
        shell.write('\r');
      },
    });
    expect(text).toContain('xec-pty-result');
    expect(text).toContain('__xec_size__30 100');
    shell.destroy();
  } finally {
    ssh.dispose(true); for (const client of clients) client.end();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
