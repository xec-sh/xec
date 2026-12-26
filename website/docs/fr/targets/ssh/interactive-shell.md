---
sidebar_position: 8
title: "Shells SSH interactifs"
description: "Utiliser la connexion SSHClient existante de Xec pour des PTY interactifs épinglés avec annulation et requêtes de shell bornées."
slug: "/fr/docs/targets/ssh/interactive-shell"
locale: "fr"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Shells SSH interactifs {#interactive-ssh-shells}

Importez directement l'implémentation SSH existante lorsque vous construisez un
terminal interactif :

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Ce paquet publié en 0.13.0 possède le même client et le même pool utilisés par
l'adaptateur SSH de Core. Consultez [le guide de la bibliothèque](../../ssh/overview.md)
pour connaître sa frontière publique.

## Épingler l'hôte avant d'envoyer des identifiants {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` observe une
empreinte d'hôte SHA256 sans s'authentifier. La valeur observée n'est pas fiable
tant qu'elle n'a pas été comparée à une source indépendante.
`sshHostFingerprint(rawPublicKey)` calcule la même empreinte au format OpenSSH
à partir d'une clé publique binaire ; une ligne texte de clé autorisée doit
d'abord être décodée depuis base64.

Fournissez une empreinte préalablement vérifiée à `connect` :

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Exigez les deux valeurs de configuration avant d'utiliser cet exemple. Sans
épinglage, le client applique par défaut la vérification stricte des hôtes
connus. N'assignez pas directement le résultat de `probeHostKey()` à une
empreinte de confiance sans vérification indépendante.

Une empreinte non concordante échoue avant l'authentification avec `EHOSTKEY`.
`expectedHostFingerprint` ne peut pas être combiné avec un `hostVerifier`
personnalisé ; il hache la clé brute. L'ancienne option `hostHash` est rejetée.
Les utilisateurs existants de l'adaptateur peuvent conserver `hostKeyChecking`
et `knownHostsPath` : la politique de confiance participe à la clé du pool et
est préservée lors de la reconnexion.

## Cycle de vie et gestion des octets {#lifecycle-and-byte-handling}

`connect` accepte un signal d'abandon pour l'établissement de la connexion.
`requestShell` accepte ses propres `{ timeoutMs, signal }` ; son délai par
défaut est de 15 secondes. Une expiration de délai, un abandon ou une connexion
fermée rejette la requête, supprime ses écouteurs et détruit un canal qui
arriverait tardivement. Ces options bornent l'établissement ; l'appelant possède
la durée de vie d'un shell déjà établi.

`dispose()` demande une déconnexion gracieuse et comporte un repli d'une
seconde. `dispose(true)` détruit immédiatement la connexion. Appelez toujours
`dispose` lorsque le propriétaire quitte ou perd son autorisation. Les
commandes interactives ne doivent pas être rejouées automatiquement après une
défaillance de connexion.

Conservez la sortie du terminal sous forme d'octets jusqu'à ce qu'elle atteigne
un décodeur en flux ou un émulateur de terminal. Utilisez la contre-pression du
canal lors de l'acceptation des entrées. Les applications exposant cette API à
distance doivent également implémenter l'autorisation, le stockage de confiance
des hôtes, les limites de session par propriétaire, les limites de sortie, les
délais de déconnexion et l'audit. Le service de terminal d'Omnitron est l'un de
ces consommateurs ; ces préoccupations de plan de contrôle n'appartiennent pas à
l'implémentation de transport de Xec.
