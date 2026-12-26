---
sidebar_position: 5
sidebar_label: "Vérifications de santé"
title: "Framework de vérification de santé"
description: "Vérifications asynchrones HTTP, TCP, de commande et personnalisées avec annulation explicite"
slug: "/fr/docs/ops/health"
locale: "fr"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Framework de vérification de santé {#health-check-framework}

`HealthChecker` évalue les observations déclarées et retourne un résultat pour chaque vérification. Les vérifications s'exécutent de manière concurrente par défaut ; `run({ sequential: true })` les exécute dans l'ordre de déclaration.

## Utilisation {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Types de vérifications {#check-types}

### HTTP {#http}

`http(url, options)` compare le statut de la réponse à `status` (200 par défaut). Le paramètre optionnel `contains` vérifie également le corps de la réponse. `method`, `headers` et `body` sont transmis à fetch. Le délai d'attente (timeout) couvre les en-têtes de réponse et la lecture du corps ; il est de dix secondes par défaut.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` indique si une connexion TCP peut être établie. Il n'authentifie ni ne valide le protocole du service. Le socket est fermé avant la résolution de la vérification. Le délai d'attente par défaut est de cinq secondes.

### Commande {#command}

`command(source, options)` accepte une source shell de confiance ou une `Command` Core avec des `args` littéraux. La commande utilise le moteur d'exécution asynchrone commun de Xec. Son échéance par défaut est de dix secondes.

`exitCode` (zéro par défaut) et le paramètre optionnel `contains` doivent tous deux correspondre. Un statut non nul peut être attendu, mais il ne contourne jamais le prédicat sur la sortie. Une commande annulée ou interrompue par un signal n'est pas considérée comme saine. Le prédicat lit la sortie exacte du protocole ; les messages de diagnostic restent assainis.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Les options de commande acceptent également `env`, `cwd` et `signal`. Préférez les vecteurs d'arguments aux chaînes shell interpolées lorsque les valeurs proviennent de la configuration ou des utilisateurs.

### Personnalisée {#custom}

Une vérification personnalisée retourne un booléen, ou une chaîne de caractères signifiant un résultat sain accompagné de ce message. Elle reçoit le signal d'annulation optionnel de l'exécution. Tout travail asynchrone personnalisé doit coopérer avec l'annulation.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Attendre que l'état soit sain {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

L'interrogation périodique (polling) utilise une échéance globale unique, incluant les vérifications actives et les délais entre tentatives. Elle n'effectue aucune vérification supplémentaire non bornée après l'échéance. Un `signal` fourni par l'appelant annule le polling et les commandes actives. L'annulation rejette l'exécution au lieu de se faire passer pour une observation ordinaire d'état non sain.

## Structure du rapport {#report-structure}

Le rapport contient `healthy`, `timestamp`, `duration` totale, la liste ordonnée `checks` ainsi qu'un résumé des décomptes sain/non sain. Chaque vérification comporte `name`, `healthy`, `duration` et éventuellement `message` ou `error`. Un vérificateur vide ne contient aucune observation ; déclarez les vérifications requises par votre politique de disponibilité avant de traiter un rapport comme une preuve de disponibilité.
