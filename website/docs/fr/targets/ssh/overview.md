---
sidebar_position: 1
title: "Vue d'ensemble des cibles SSH"
description: "Exécution de commandes à distance via SSH avec pool de connexions, sudo et tunnels"
slug: "/fr/docs/targets/ssh/overview"
locale: "fr"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Vue d'ensemble des cibles SSH {#ssh-target-overview}

## Vue d'ensemble {#overview}

Les cibles SSH exécutent des commandes sur des hôtes distants via le pool de connexions, la
vérification d'hôte, le cycle de vie des commandes, les API SFTP et de transfert de ports de Xec.
L'adaptateur publié en 0.13.0 délègue les connexions et la durée de vie du protocole à
[la bibliothèque SSH](../../ssh/overview.md). Un échec de connexion avant l'envoi peut être relancé ;
une réponse de commande perdue ne peut pas être rejouée en toute sécurité. Consultez
[Fiabilité et propriété SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Configuration des cibles {#target-configuration}

Les cibles définies dans `.xec/config.yaml` sont résolues par la CLI (`xec on`, `xec in`, `$target`
dans les scripts) en exactement ces champs — tout autre champ dans le YAML d'une cible n'est pas
transmis à la connexion :

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Le pool de connexions, sudo et la concurrence SFTP ne sont pas des réglages YAML par cible — ce sont
des configurations de l'adaptateur à l'échelle du processus. Consultez
[Configuration des connexions](./connection-config.md).

## Exécution de commandes {#command-execution}

`$.ssh(target)` renvoie un contexte appelable. L'appeler avec un littéral de gabarit exécute via
SSH ; chaînez des méthodes avant l'appel pour configurer la commande :

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Chacune de ces méthodes renvoie un nouveau contexte, elles se composent donc :
`$.ssh(target).cd('/app').timeout('30s')`. Un délai d'expiration accepte des millisecondes ou une
chaîne de durée.

Les contextes de cible partagent l'exécution de commandes balisées et la configuration fluide des
commandes. Acceptez la fonction de commande lorsqu'une étape n'a besoin que d'exécuter une
commande :

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

En plus de cela, un contexte SSH ajoute ce que seul SSH peut offrir : `.tunnel()`,
`.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` et
`.downloadDirectory()`. Celles-ci survivent à `.with()`, de sorte que configurer une cible ne vous
prive pas de la raison pour laquelle vous l'avez choisie.

### Diffusion en continu {#streaming}

L'objet renvoyé par l'appel au contexte est une `ProcessPromise` normale :

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Transfert de fichiers {#file-transfer}

Les opérations SFTP sont des méthodes sur le contexte SSH, et non un client séparé :

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Les transferts de répertoires préservent les répertoires vides et incluent les fichiers cachés à
moins qu'un rappel `validate` ne les exclue. Les liens symboliques et les fichiers spéciaux ne sont
ni parcourus ni copiés. SFTP peut être désactivé à l'échelle de l'adaptateur
(`sftp: { enabled: false }`) ; consultez [Configuration des connexions](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Définir `sudo.enabled` enveloppe toute la commande dans `sudo` (ou `sudo -u <user>`) — la commande
que vous écrivez ne doit pas elle-même commencer par `sudo`. Consultez
[Gestion sécurisée des mots de passe sudo](./sudo-security.md) pour connaître les méthodes de
transmission du mot de passe et leurs véritables propriétés de sécurité.

## Redirection de ports {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Il n'y a ni redirection dynamique (SOCKS) ni chaînage d'hôtes de rebond — consultez
[Tunnels](./tunneling.md) pour savoir ce que font réellement les deux types de tunnels pris en
charge.

## Gestion des erreurs {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Chaque erreur levée par l'adaptateur étend `ExecutionError`, qui porte un champ `.kind` stable
(`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`)
ainsi qu'un accesseur `.recoverable` — aiguillez sur `.kind`, et non sur `.message`, qui change entre
les versions. `error.code` est une chaîne fixe telle que `'CONNECTION_FAILED'`, et non un errno du
système d'exploitation ; l'errno (`ECONNREFUSED`, etc.) se trouve sur `error.originalError` pour
`ConnectionError`.

Une commande dont l'achèvement ne peut pas être confirmé échoue avec `kind: 'outcome-unknown'` et
`recoverable: false`. Xec ne la rejoue pas, y compris via `.retry()`. Vérifiez l'effet à distance
avant toute nouvelle tentative explicite. L'annulation et la fermeture de canal ne prouvent pas la
terminaison des processus distants détachés.

## Événements {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Autres événements réels : `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`,
`ssh:tunnel-created`, `ssh:tunnel-closed`, ainsi que les événements indépendants de l'adaptateur
`connection:open` / `connection:close`.

## Terminaux interactifs {#interactive-terminals}

Utilisez la classe `SSHClient` existante via `@xec-sh/ssh` pour les
[shells PTY interactifs](./interactive-shell.md), les empreintes d'hôte vérifiées indépendamment, la
configuration annulable et les requêtes de shell bornées.

## Documentation connexe {#related-documentation}

- [Authentification](./authentication.md) - authentification par mot de passe et clé privée, vérification de clé d'hôte
- [Configuration des connexions](./connection-config.md) - pool, délais d'expiration et réglages à l'échelle de l'adaptateur
- [Tunnels](./tunneling.md) - redirection de ports locale et inverse
- [Opérations par lot](./batch-operations.md) - exécution de commandes sur plusieurs hôtes
- [Gestion sécurisée des mots de passe sudo](./sudo-security.md) - méthodes de transmission du mot de passe sudo
- [API de l'adaptateur SSH](../../core/execution-engine/adapters/ssh-adapter.md) - référence d'API
