---
title: "Wdrażanie aplikacji Node.js"
description: "Wdrażanie usług Node.js z jawnymi kontraktami wydania i akceptacji"
slug: "/pl/docs/recipes/deployment/node-app-deploy"
locale: "pl"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Wdrażanie aplikacji Node.js {#nodejs-application-deployment}

## Problem {#problem}

Aktualizacja kodu źródłowego, instalacja zależności, przełączenie procesu oraz zdrowa aplikacja to różne stany. Wdrożenie musi zachować to rozróżnienie i zapewniać znaną ścieżkę odzyskiwania.

## Rozwiązanie {#solution}

Użyj współdzielonego obiektu `Deployer`, aby koordynować cele. Aplikacja jest właścicielem instalacji wydania, menedżera procesów, zgodności bazy danych oraz trwałego zapisu poprzedniego wydania. Xec koordynuje hooki i raportuje wynik każdego celu; nie wnioskuje tego protokołu na podstawie `git pull` ani nazwy procesu.

## Szybki przykład {#quick-example}

Cel zawiera już zweryfikowane skrypty pakietu `deploy:release` oraz `verify:release`. Przekazuj niezmienny identyfikator wydania zamiast `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Te dwa skrypty pakietu muszą rzeczywiście instalować/aktywować i weryfikować to wydanie. Xec nie dostarcza poleceń o takich nazwach specyficznych dla aplikacji.

## Kompletny przepis wdrożeniowy {#complete-deployment-recipe}

### Konfiguracja {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Zainicjuj oczekiwany klucz hosta oraz poświadczenia przed uruchomieniem. Punkt wejścia wdrożenia aplikacji musi serializować kolidujące aktualizacje tej samej instalacji.

### Skrypt wdrożeniowy {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` sprawdza archiwum, zgodność oraz dostępne wydanie odzyskiwania bez przełączania procesów. `deploy:activate` przełącza instalację. `verify:release` sprawdza zarówno tożsamość, jak i zachowanie. `deploy:restore-reviewed` przywraca trwały poprzednio zaakceptowany stan i weryfikuje go; musi być bezpieczny także wtedy, gdy przygotowanie nie powiodło się przed aktywacją. Zdefiniuj te skrypty w docelowym projekcie. Wynik obiektu `Deployer` w pamięci nie jest trwałym rejestrem wydań.

### Kontrole przed wdrożeniem {#pre-deployment-checks}

Przed pierwszą mutacją zweryfikuj tożsamość celu, dostępne miejsce na dysku, dokładny skrót (digest) artefaktu, zgodność schematu oraz artefakt odzyskiwania. Uruchom zadeklarowane kontrole projektu:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Nie instaluj ponownie zależności produkcyjnych w aktywnym katalogu jako sondy wstępnej (preflight probe).

### Walidacja po wdrożeniu {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Sam kod HTTP 200 nie odróżnia nowego wydania od starego procesu, który nadal obsługuje ruch.

## Wdrożenie bez przestojów {#zero-downtime-deployment}

Dostępność zależy od kontraktu gotowości aplikacji, zapasowej pojemności, wygaszania połączeń (connection draining) oraz kompatybilnych przejść stanu. Strategia krocząca (rolling) kontroluje jedynie kolejność celów; nie zamieni pojedynczego procesu ani niekompatybilnej migracji w aktualizację bez przestojów. Przetestuj rzeczywiste przejście i odzyskiwanie przed udzieleniem takiej gwarancji.

## Wdrożenie oparte na Dockerze {#docker-based-deployment}

Użyj [przepisu wdrożenia Docker](docker-deploy.md) dla niezmiennego obrazu oraz jawnego projektu Compose. Unikaj budowania na każdym hoście produkcyjnym i ponownego tagowania nieznanego obrazu jako poprzedniego wydania.

## Przykłady użycia {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

Przykładowy identyfikator musi zostać zastąpiony rzeczywistym, przygotowanym wydaniem dostępnym dla danego celu.

## Dobre praktyki {#best-practices}

Rozdzielaj przygotowanie, aktywację oraz akceptację. Zachowuj poprzedni artefakt oraz politykę odzyskiwania danych. Stosuj blokadę na poziomie instalacji, ograniczone operacje oraz jawne kontrole tożsamości aplikacji. Nie ponawiaj częściowo wykonanej mutacji, dopóki jej wynik nie jest znany.

## Typowe wzorce {#common-patterns}

### Konfiguracja specyficzna dla środowiska {#environment-specific-configuration}

Rozwiązuj zadeklarowaną konfigurację, zamiast interpretować nazwę środowiska jako nazwę hosta:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Brakujący cel produkcyjny kończy się błędem; nigdy nie wybiera po cichu maszyny lokalnej.

### Wdrożenie równoległe {#parallel-deployment}

Dla niezależnych instalacji skonfiguruj `Deployer` z `strategy: 'rolling'` oraz zweryfikowanym limitem `maxConcurrent`. Hooki muszą rozwiązywać `ctx.target` do silnika danej instalacji. Unikaj drugiego, nieograniczonego `Promise.all` wokół już zarządzanego wdrożenia.

### Wdrożenie sekwencyjne z walidacją {#sequential-deployment-with-validation}

Użyj `maxConcurrent: 1` oraz `abortOnFirstFailure: true`. Następny cel uruchamia się dopiero po zakończeniu hooków i weryfikacji poprzedniego celu; cel zakończony niepowodzeniem oraz cele pominięte pozostają widoczne w wyniku.

## Rozwiązywanie problemów {#troubleshooting}

### Wdrożenie kończy się niepowodzeniem {#deployment-fails}

Sprawdź wynik oraz nazwany cel przed ponowną próbą:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

Polecenie aplikacji `deploy:status` powinno wskazywać wybrane wydanie oraz wszelkie nieukończone przejście.

### Procedura wycofania zmian (rollback) {#rollback-procedure}

Użyj zapisanego wydania odzyskiwania i jego zweryfikowanego artefaktu, a nie odgadniętej rewizji Git. Hook wycofania ma własny ograniczony zakres odzyskiwania, a jego błąd jest raportowany osobno. Przywrócenie kodu nie cofa zmian w bazie danych; niekompatybilne migracje danych wymagają własnego planu odzyskiwania.

## Powiązane tematy {#related-topics}

- [Wdrażanie z Dockerem](docker-deploy.md)
- [Kontrole kondycji](../maintenance/health-checks.md)
- [Kopie zapasowe i przywracanie](../maintenance/backup-restore.md)
- [API wdrażania](../../ops/deploy.md)
