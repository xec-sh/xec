---
sidebar_position: 3
title: "Automatyzacja wdrożeń"
description: "Przećwicz lokalnie wdrożenie kanarkowe w Xec, zweryfikuj artefakt i przetestuj wycofanie zmian przed podłączeniem docelowego środowiska wdrożeniowego."
slug: "/pl/docs/guides/automation/deployment"
locale: "pl"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Automatyzacja wdrożeń {#deployment-automation}

Zacznij od powtarzalnego [sprawdzenia CI](./ci-cd-pipelines.md) i niezmiennego
artefaktu. Użyj polecenia projektu, aby zdecydować, które cele mogą się zmienić, jak
zweryfikować wynik i kiedy się zatrzymać. Przećwicz ścieżkę błędu, zanim dasz
poleceniu dostęp do współdzielonego środowiska.

## Przegląd {#overview}

Zadanie w `.xec/config.yaml` może bezpośrednio wywołać istniejące narzędzie wdrożeniowe.
Gdy projekt wymaga opcji i odzyskiwania na poziomie pojedynczego celu, umieść implementację
w `.xec/commands/` i użyj klasy [`Deployer`](../../ops/deploy.md) z
`@xec-sh/ops/deploy`. Wywołuj to polecenie bezpośrednio z CI oraz terminala.

`Deployer` planuje cele i uruchamia Twoje punkty zaczepienia (hooki). Cel to łańcuch znaków przekazywany
do tych hooków. Samo nazwanie serwera nie otwiera do niego połączenia. Hooki
wybierają transport, sprawdzają tożsamość celu i wprowadzają zmianę.

## Podstawowe wzorce wdrożeń {#basic-deployment-patterns}

### Proste wdrożenie oparte na plikach {#simple-file-based-deployment}

Wypróbuj to z niepustym plikiem `dist/index.html` z lokalnego budowania. Przykład
wymaga w projekcie pakietów `@xec-sh/cli`, `@xec-sh/ops` oraz `commander`. Zapisz go
jako `.xec/commands/rehearse.ts`. Oba cele to pliki w nowym katalogu
tymczasowym. Polecenie nigdy nie modyfikuje Twojej kompilacji ani nie łączy się z serwerem.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Uruchom każdy przypadek z katalogu głównego projektu. Drugie wywołanie kończy się niepowodzeniem celowo.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Przypadek | Pierwszy cel | Drugi cel | Proces |
| --- | --- | --- | --- |
| Poprawna kompilacja | Skrót się zgadza | Skrót się zgadza | Kończy się sukcesem |
| Uszkodzona pierwsza kopia | Weryfikacja nieudana, `rolledBack: true` | `skipped: true` | Kończy się błędem |

Potwierdzenie zlicza pominięte cele w polu `summary.failed`. Sprawdź `targets`, aby
odróżnić nieudane sprawdzenie od celu, który w ogóle nie został dotknięty. Polecenie projektu
konwertuje nieudany wynik na kod błędu procesu dla CI.

### Wdrożenie oparte na Git {#git-based-deployment}

Zapisuj commit źródłowy razem ze skrótem kompilacji. W produkcji porównaj
bajty ze skrótem z zatwierdzonej kompilacji przed jakimkolwiek zapisem. Lokalna
próba sama oblicza swój skrót i potrafi wykryć jedynie błędy kopiowania.
Dla wydań pakietów użyj [API wydań](../../ops/release.md).

## Wdrożenia bez przestojów {#zero-downtime-deployments}

Utrzymuj bieżące wydanie dostępne, dopóki kandydat nie przejdzie rzeczywistej sondy gotowości.
Sprawdź pojemność, kompatybilność bazy danych oraz opróżnianie połączeń przed
przekierowaniem ruchu. Mierz błędy i opóźnienia również spoza samego celu.

### Wdrożenie Blue-Green {#blue-green-deployment}

Strategie `blue-green` i `all-at-once` uruchamiają cele współbieżnie. Aplikacja
nadal musi przygotować nieaktywne środowisko, zweryfikować je i przełączyć
router tylko wtedy, gdy aktywna rewizja jest tą oczekiwaną. Zachowaj poprzednią
trasę oraz jej zasoby do zamknięcia okna wycofania.

### Wdrożenie kroczące {#rolling-deployment}

Użyj `rolling` z `maxConcurrent: 1` oraz `abortOnFirstFailure: true`, gdy
tylko jedna replika może być niedostępna. Wyższy limit pozwala już rozpoczętym
zadaniom dokończyć działanie po awarii innego celu.

## Wdrożenia kontenerowe {#container-deployments}

Użyj skrótu obrazu w rekordzie wdrożenia. Pozwól platformie zarządzać harmonogramowaniem
w obrębie usługi, a Xec wykorzystaj do sekwencjonowania niezależnych środowisk.

### Wdrożenie Docker {#docker-deployment}

Sprawdź tożsamość obrazu uruchomionego kontenera oraz jego kondycję. Zweryfikuj trwałe
punkty montowania przed zastąpieniem kontenera przechowującego stan.

### Wdrożenie Docker Compose {#docker-compose-deployment}

Przejrzyj rozwiązany projekt i objęte nim usługi. Wyłącz wolumeny baz danych oraz
współdzielone sieci z rutynowego wycofywania aplikacji.

### Wdrożenie Kubernetes {#kubernetes-deployment}

Poczekaj, aż docelowa generacja obciążenia osiągnie stan gotowości. Zdrowy pod ze
starszej rewizji nie potwierdza, że kandydat obsługuje żądania.

## Wdrożenia na platformach chmurowych {#cloud-platform-deployments}

Przekaż identyfikator rewizji dostawcy z operacji wdrożenia do etapu weryfikacji.
Jeśli odpowiedź zostanie utracona, sprawdź status tej operacji przed próbą kolejnego zapisu.

### Wdrożenie AWS ECS {#aws-ecs-deployment}

Zidentyfikuj docelową definicję zadania (task definition) i zweryfikuj jej zdrowe zadania obsługujące ruch
niezależnie od poprzedniego wdrożenia.

### Wdrożenie Google Cloud Run {#google-cloud-run-deployment}

Sprawdź rewizję kandydata i zapisz przydziały ruchu przed ich zmianą.
Przywróć zapisany przydział, jeśli nowa trasa zawiedzie.

### Wdrożenie Azure App Service {#azure-app-service-deployment}

Zweryfikuj slot stagingowy i jego ustawienia specyficzne dla slotu przed zamianą. Odpytaj
publiczny punkt końcowy po operacji i potwierdź, którą kompilację serwuje.

## Strategie wdrożeń {#deployment-strategies}

### Wdrożenie kanarkowe {#canary-deployment}

Strategia `canary` uruchamia najpierw wyłącznie pierwszy wpis z `targets`. Dopiero pomyślny wynik
uruchamia kroczące wdrożenie pozostałych. Wybierz pierwszy wpis świadomie.
Jeśli potrzebujesz procentowego podziału ruchu lub okna obserwacji, zaimplementuj tę
politykę w swoich hookach routingu i weryfikacji.

### Wdrożenie z flagami funkcji {#feature-flag-deployment}

Śledź wydanie i stan flag oddzielnie. Przetestuj, czy przywrócenie
poprzedniej wartości flagi jest bezpieczne dla danych zapisanych już przez nowy kod.

## Strategie wycofywania zmian {#rollback-strategies}

### Automatyczne wycofywanie {#automated-rollback}

Jeśli hook celu zakończy się niepowodzeniem, Xec wywołuje skonfigurowany `rollback`, a następnie
`onError` z osobnymi zakresami odzyskiwania. Wycofanie może uruchomić się po błędzie
w `beforeDeploy`, więc sprawdź, czy cokolwiek się zmieniło. Nigdy nie cofaj późniejszego
wdrożenia innego operatora. Niepowodzenie jednego celu nie wycofuje automatycznie
wcześniejszych sukcesów na pozostałych celach.

`deployer.rollback()` ponownie wdraża znaną poprawną wersję przez tę samą
instancję i wymaga hooka rollback. Jego historia wersji żyje w pamięci.
Dla późniejszego zadania CI zapisz poprzednią wersję, tożsamości celów oraz wynik
wdrożenia w magazynie z kontrolą dostępu. Przećwicz przywracanie wraz z rzeczywistymi testami
kompatybilności danych przed włączeniem automatycznego wycofywania.

## Konfiguracja wdrożenia {#deployment-configuration}

### Konfiguracja zależna od środowiska {#environment-based-config}

Rozwiąż zweryfikowaną nazwę środowiska do listy dozwolonych celów. Przechowuj sekrety
w środowisku wdrożeniowym. Ustaw limit `timeout` dla pojedynczego celu w milisekundach
i przekazuj `signal` hooka do operacji obsługujących anulowanie.

## Dobre praktyki {#best-practices}

### 1. Sprawdzenia przed wdrożeniem {#1-pre-deployment-checks}

Sprawdź docelową tożsamość, skrót artefaktu, bieżącą rewizję, pojemność
oraz ścieżkę odzyskiwania przed pierwszą zmianą. Przerwij przy nieznanym celu.

### 2. Powiadomienia o wdrożeniu {#2-deployment-notifications}

Powiadom właściciela na podstawie zarejestrowanego wyniku. Raportuj niepowodzenie wdrożenia,
niepowodzenie wycofania i niepowodzenie powiadomienia oddzielnie.

### 3. Logowanie wdrożeń {#3-deployment-logging}

Zachowaj wersję, cel, czas trwania oraz wynik. Próba lokalna wypisuje cały
wynik lokalny. W produkcji zredaguj błędy i poświadczenia przed
opublikowaniem jakiegokolwiek raportu.

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

| Obserwacja | Co sprawdzić |
| --- | --- |
| Każdy cel przechodzi natychmiast | Bez `verify` ani `healthCheck` domyślne sprawdzenie kondycji kończy się sukcesem. |
| Skonfigurowana sonda nigdy się nie uruchamia | Własny `verify` zastępuje wbudowane sprawdzenie. Wywołaj `await ctx.healthCheck()` w tym hooku, aby je uwzględnić. |
| Rozproszone wdrożenie częściowo się nie powiodło | Sprawdź każdy cel, w tym `skipped`, `rollbackError` oraz `handlerError`. Uzgodnij stan na żywo przed ponowną próbą. |
| Żądanie z przekroczonym limitem czasu mogło zmienić cel | Odczytaj aktywną rewizję i status operacji. Unikaj ślepych ponowień. |

## Następne kroki {#next-steps}

Zobacz [polecenia niestandardowe](../../commands/custom/creating-commands.md) w celu rejestracji
poleceń oraz [automatyzację testów](./testing.md) w celu testowania ścieżek awarii.

## Podsumowanie {#summary}

Używaj tego samego polecenia do ćwiczenia zarówno sukcesu, jak i awarii. Przed produkcją
zastąp tymczasowe operacje na plikach zweryfikowanym mechanizmem wdrożeniowym
i udowodnij, że nieudany kandydat pozostawia działające wydanie dostępne dla użytkowników.
