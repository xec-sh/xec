---
title: "Adaptateur SSH"
description: "L'API SSH de Xec, ses règles de propriété et les liens vers les guides d'utilisation complets."
slug: "/fr/docs/core/execution-engine/adapters/ssh-adapter"
locale: "fr"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# Adaptateur SSH {#ssh-adapter}

Utilisez une cible SSH pour les commandes, les transferts de fichiers et les tunnels. L'adaptateur gère la composition des commandes, la livraison des sorties et les résultats d'exécution ; `@xec-sh/ssh` gère la confiance des hôtes, les connexions mutualisées et la durée de vie des canaux. La limite publiée en 0.13.0 supprime les mécanismes bas niveau dupliqués dans Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Propriété et résultat |
| --- | --- |
| `$.ssh(target)` | Contexte de cible appelable ; les méthodes de configuration préservent la cible et les utilitaires SSH. |
| `uploadFile`, `downloadFile` | Transfert SFTP avec annulation, limites d'inactivité et bail de pool conservé. |
| `uploadDirectory`, `downloadDirectory` | Copies concurrentes bornées, incluant les fichiers cachés et les répertoires vides ; rejettent les transferts incomplets. |
| `tunnel`, `reverseTunnel` | Cible explicite, accusé de fermeture, promesse `closed` et bail de connexion conservé. |
| `SSHClient` depuis `@xec-sh/ssh` | Client avancé pour les canaux, SFTP, l'authentification personnalisée, les sous-systèmes et la redirection. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Contrats publics Xec ; aucune dépendance de type de transport supplémentaire. |

Une commande interrompue peut avoir un résultat inconnu. Xec signale cette situation et ne la rejoue pas automatiquement. Un transfert peut laisser une destination partielle. Consultez [Fiabilité et propriété](../../../targets/ssh/reliability.md) avant de concevoir une reprise.

- [Vue d'ensemble des cibles](../../../targets/ssh/overview.md) : commandes, opérations sur fichiers et événements.
- [Configuration de connexion](../../../targets/ssh/connection-config.md) : durée de vie du pool et délais d'expiration.
- [Authentification](../../../targets/ssh/authentication.md) : clés, agents et vérification des hôtes.
- [Shells interactifs](../../../targets/ssh/interactive-shell.md) : PTY, redimensionnement et annulation.
- [Tunnels](../../../targets/ssh/tunneling.md) : redirection locale et inverse.
- [Opérations par lots](../../../targets/ssh/batch-operations.md) : cibles multiples et concurrence.
- [Sécurité sudo](../../../targets/ssh/sudo-security.md) : élévation de privilèges et transmission des identifiants.
