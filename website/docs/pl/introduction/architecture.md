---
title: "Architektura"
description: "Architektura techniczna i projekt Xec"
slug: "/pl/docs/introduction/architecture"
locale: "pl"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Architektura {#architecture}

## Przegląd systemu {#system-overview}

Xec udostępnia trzy punkty wejścia dla tego samego modelu wykonywania: CLI do bezpośrednich operacji, skrypty TypeScript oraz wywołania biblioteki do kontroli programistycznej, a także zadania projektowe dla powtarzalnych przepływów pracy. Core odpowiada za wykonywanie poleceń; Ops odpowiada za kompozycję operacji. CLI dodaje parsowanie, konfigurację i interakcję bez tworzenia osobnego silnika wykonywania.

Ta strona opisuje architekturę repozytorium. Zainstalowane wersje udostępniają wyłącznie swoje opublikowane API; nieopublikowana zmiana w kodzie źródłowym nie jest dostępna tylko dlatego, że jej dokumentacja uległa zmianie. Strona [Kiedy używać Xec](./when-to-use.md) wyjaśnia wybór między punktami wejścia oraz ich granice.

## Struktura monorepo {#monorepo-structure}

Opublikowane polecenia Xec zarządzają przepływem pracy w repozytorium; Turborepo zarządza grafem budowania i pamięcią podręczną przestrzeni roboczej:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — Aplikacja CLI (@xec-sh/cli) — cienka warstwa otaczająca
- `packages/`
  - `core/` — Silnik wykonywania poleceń powłoki (@xec-sh/core)
  - `ssh/` — Protokół SSH, zaufanie i własność połączeń (@xec-sh/ssh)
  - `ops/` — Biblioteka operacji DevOps (@xec-sh/ops)
  - `kit/` — Komponenty TUI/CLI (@xec-sh/kit)
  - `loader/` — Ładowanie skryptów i modułów (@xec-sh/loader)
  - `testing/` — Współdzielone narzędzia testowe (@xec-sh/testing)
- `.xec/`
  - `commands/` — Natywne polecenia projektowe i ich schematy argumentów
  - `lib/` — Współdzielona implementacja poleceń repozytorium
  - `config.yaml` — Przepływy pracy projektu
- `website/` — Witryna dokumentacji oparta na Lumen + Prism
- `turbo.json` — Graf zadań i pamięć podręczna przestrzeni roboczej
:::
### Zależności pakietów {#package-dependencies}

Strzałki wskazują od każdego pakietu do pakietów, które importuje on w czasie wykonywania. `@xec-sh/testing` nie został pokazany — nie zależy od innych pakietów Xec i jest wykorzystywany przez zestawy testów Vitest poprzez wymaganą zależność równorzędną runnera.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Główne komponenty {#core-components}

### 1. Silnik wykonywania {#1-execution-engine}

Silnik wykonywania (`packages/core/src/core/execution-engine.ts`) jest centralnym komponentem, który:

- Parsuje szablony poleceń
- Wybiera odpowiednie adaptery
- Zarządza cyklem życia wykonania
- Obsługuje strumieniowanie i buforowanie
- Zapewnia obsługę błędów

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. System adapterów {#2-adapter-system}

Adaptery (`packages/core/src/adapters/`) zapewniają implementacje specyficzne dla środowiska:

#### Interfejs bazowego adaptera {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Implementacje adapterów {#adapter-implementations}

- **LocalAdapter**: Natywne wykonywanie procesów
- **SSHAdapter**: Zdalne wykonywanie przez SSH
- **DockerAdapter**: Wykonywanie w kontenerach przez API Dockera
- **KubernetesAdapter**: Wykonywanie w podach przez kubectl

### 3. Konstruktor poleceń {#3-command-builder}

Silnik parsuje otagowane szablony, escapuje ich interpolowane wartości i przekazuje obiekt `Command` do wybranego adaptera. Składnia powłoki w ciągach znaków pozostaje jawna; wartości nie są traktowane jako programy powłoki:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Zarządzanie połączeniami {#4-connection-management}

#### Pula połączeń {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### Pula połączeń SSH {#ssh-connection-pool}

W opublikowanej architekturze 0.13.0 właścicielem tej puli jest `@xec-sh/ssh`. Core zarządza polityką poleceń i mapowaniem wyników bez drugiego rejestru połączeń. Zobacz [połączenia i awarie](../ssh/connections.md).

- Utrzymuje trwałe połączenia SSH
- Konfigurowalny rozmiar puli i limit bezczynności
- Zerwane połączenia są odrzucane; niepewne skutki zdalnych operacji nie są po cichu powtarzane
- Kontrole stanu połączeń

### 5. Warstwa CLI {#5-cli-layer}

CLI (`apps/xec/src/`) zapewnia:

- Parsowanie i routing poleceń
- Ładowanie konfiguracji
- Wykonywanie skryptów
- Zarządzanie zadaniami
- Funkcje interaktywne

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Przepływ danych {#data-flow}

### Przepływ wykonywania polecenia {#command-execution-flow}

Polecenie przechodzi z CLI przez silnik do wybranego adaptera, a wynik wraca tą samą ścieżką:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Ładowanie konfiguracji {#configuration-loading}

Konfiguracja jest scalana z trzech źródeł przed rozpoczęciem wykonania:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Przetwarzanie literałów szablonowych {#template-literal-processing}

### Faza parsowania {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Faza kompilacji {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Architektura błędów {#error-architecture}

### Hierarchia błędów {#error-hierarchy}

Błędy wykonania korzystają z eksportowanych klas błędów w `packages/core/src/core/error.ts`. Błędy wejścia i aplikacji mogą być również zwykłymi błędami JavaScript. Używaj rzeczywistych klas oraz stabilnych pól `code`/`kind`:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Przepływ błędów {#error-flow}

Nieudane wykonanie pojawia się jako podklasa odpowiadająca temu, co poszło nie tak:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Optymalizacje wydajnościowe {#performance-optimizations}

### 1. Pula połączeń {#1-connection-pooling}

- **SSH**: Ponowne użycie połączeń SSH między poleceniami
- **Docker**: Utrzymywanie połączeń klienta Dockera
- **Kubernetes**: Zachowywanie jawnie wybranego kontekstu i pliku kubeconfig dla każdej operacji

### 2. Leniwe ładowanie {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Przetwarzanie strumieniowe {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Wykonywanie równoległe {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Architektura bezpieczeństwa {#security-architecture}

### 1. Sanityzacja danych wejściowych {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Zarządzanie sekretami {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Model uprawnień {#3-permission-model}

Xec działa z uprawnieniami swojego lokalnego procesu oraz skonfigurowanej tożsamości zdalnej. Nie jest to piaskownica systemu operacyjnego. Używaj ograniczonych tożsamości usługowych i poświadczeń docelowych oraz włączaj wyłącznie te adaptery i operacje, których wymaga aplikacja. Escapowanie poleceń i maskowanie danych w diagnostyce nie zastępują autoryzacji.

## Punkty rozszerzeń {#extension-points}

### 1. Niestandardowe adaptery {#1-custom-adapters}

Implementacje adapterów są zgodne z wewnętrznym kontraktem `BaseAdapter` oraz rejestrem silnika. Jest to wkład w pakiet Core, a nie osobne publiczne API wtyczek. [Przewodnik tworzenia adapterów](../core/execution-engine/adapters/concept.md) opisuje walidację, strumieniowanie, błędy i zwalnianie zasobów. Nie kopiuj skróconego interfejsu z dokumentacji do osobnego mechanizmu wykonywania.

### 2. Haki poleceń {#2-command-hooks}

Używaj zadeklarowanych przez silnik haków i typów zdarzeń do obserwacji. Oddzielaj telemetrię od wykonywalnych danych wejściowych oraz zachowuj propagację błędów i anulowanie. [Dokumentacja referencyjna execution-engine](../api/execution-engine.md) opisuje publiczną powierzchnię API.

### 3. System wtyczek {#3-plugin-system}

CLI wykrywa polecenia projektowe w `.xec/commands`; biblioteki komponuje się za pomocą zwykłych importów i funkcji. Nie ma osobnego publicznego kontraktu `Plugin.install(xec)`. Zobacz [tworzenie poleceń](../commands/custom/creating-commands.md).

## Architektura testowania {#testing-architecture}

### Testy jednostkowe {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Testy integracyjne {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Narzędzia testowe {#test-utilities}

`@xec-sh/testing` udostępnia nazwane środowiska testowe SSH/Docker, menedżer klastra Kind, wykrywanie plików binarnych oraz walidację nazw powłok. Wymaga zadeklarowanego runnera Vitest; pominięcia środowisk testowych muszą pozostać widoczne w wynikach testów.

## System budowania {#build-system}

### Potok Turborepo {#turborepo-pipeline}

Repozytorium korzysta z przypiętej, opublikowanej wersji Xec CLI do uruchamiania zadań projektowych z `.xec/config.yaml`. Xec zarządza przepływem pracy i polityką wydań; Turbo zarządza grafem zależności przestrzeni roboczej, kolejnością budowania i pamięcią podręczną zadań. `pnpm build` wywołuje `xec run build`, co uruchamia `turbo run build --filter=@xec-sh/cli`. Wybiera to CLI oraz wymagane dla niego paczki do zbudowania. `pnpm build:full` buduje wszystkie przestrzenie robocze.

Budowania zależą od zbudowanych zależności z przestrzeni roboczej. Sprawdzanie typów czeka na te zbudowane deklaracje publiczne, a następnie ponownie wykorzystuje pamięć podręczną zadań Turbo. Współdzielona konfiguracja TypeScript oraz programy uruchamiające kompilator są jawnymi globalnymi danymi wejściowymi pamięci podręcznej: zmiana sposobu kompilacji pakietu unieważnia powiązane wyniki w pamięci podręcznej. Polecenia repozytorium mają osobne sprawdzanie typów w `.xec/tsconfig.json` i są lintowane razem ze źródłami pakietów.

Każdy skrypt pakietu wywołuje opublikowany sterownik z katalogu głównego repozytorium: na przykład `pnpm --dir ../.. run package:build packages/core`. Skrypt główny używa Node do bezpośredniego uruchamiania przypiętego Xec CLI, również w odizolowanej migawce wydania ze świeżo zainstalowanymi zależnościami. Wspólny potok Ops waliduje konfigurację kompilatora, emituje pliki do prywatnego katalogu sąsiadującego z `dist`, opcjonalnie pakuje Kit przy użyciu Bun i sprawdza wyjście przed zastąpieniem `dist`. Zachowuje ścieżki map źródeł i wyklucza pliki pamięci podręcznej kompilatora z artefaktu. `xec package clean` usuwa wyłącznie wygenerowany katalog `dist` danego pakietu. Obie operacje przejmują tę samą blokadę per pakiet, co przygotowanie wydania.

Błędy kompilacji pozostawiają poprzedni artefakt nienaruszony. Nieudana instalacja przywraca go, gdy system plików potwierdza takie odzyskanie; nieudane odzyskanie zachowuje stary i nowy katalog oraz blokadę własności do inspekcji. Ta publikacja oparta na dwóch zmianach nazwy nie jest atomową transakcją systemu plików odporną na awarię: przerwanie procesu między zmianami nazwy wymaga uzgodnienia tych konkretnych ścieżek. Błędy czyszczenia zachowują pierwotną awarię zamiast ją maskować.

Trafienie pamięci podręcznej Turbo jest wynikiem zadania nadającym się do ponownego użycia, a nie akceptacją wydania. API wydań osobno sprawdza tożsamość źródeł, bajty archiwum oraz kontrakty konsumenta przed publikacją. Natywne testy integracyjne nadal wymagają własnego rzeczywistego środowiska uruchomieniowego i zewnętrznych środowisk testowych. Nie można ich zastąpić wcześniej zapisanym w pamięci podręcznej wynikiem testów jednostkowych.

### Konfiguracja TypeScript {#typescript-configuration}

Budowania i sprawdzanie typów używają **TypeScript 7** przez zadeklarowany alias `@typescript/native`. Jego plik wykonywalny `tsc` jest wybierany przez skrypty pakietów oraz wspólny program uruchamiający kompilator. Import `typescript` jest osobno powiązany z JavaScript Compiler API pakietu TypeScript 6 dla narzędzi analizujących źródłowe drzewa AST; nie wybiera on kompilatora budowania.

Główny plik `tsconfig.json` dostarcza ścisłe sprawdzanie oraz semantykę modułów NodeNext. Konfiguracje pakietów deklarują własne granice źródeł i wyjścia. Emisja JavaScript oraz generowanie deklaracji są częścią budowania pakietu; `typecheck` używa `--noEmit`. Dokładne zainstalowane wersje pochodzą z zamrożonego pliku blokady (`lockfile`).

Zmiana orkiestratora nie przyspiesza działania kompilatora. Oceniaj szybkość budowania od końca do końca przy użyciu tych samych źródeł, kompilatora, maszyny i stanu pamięci podręcznej, w tym w przypadku budowania bez zmian oraz po zmianie w pojedynczym pakiecie. Zachowuj jawnego właściciela grafu i pamięci podręcznej zamiast dodawać drugi harmonogram budowania wewnątrz polecenia projektowego.

## Architektura wdrażania {#deployment-architecture}

### Publikowanie pakietów {#package-publishing}

Repozytorium rejestruje `workspaceRelease` z `@xec-sh/cli/release`. Jego polityka określa zakres pakietów, repozytorium GitHub, rejestr, wymagane CI oraz sprawdzenia archiwów dla Core, SSH i narzędzi pomocniczych Linux.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Ponowna próba wykorzystuje zapieczętowane bajty oraz oryginalny zakres notatek. Jeśli pozostało jedynie odzyskiwanie po stronie GitHub, `--github-only` weryfikuje pełny inwentarz rejestru przed zapisaniem wydania. Zobacz [Zweryfikowane wydania pakietów](../ops/release.md), aby poznać wymagania wstępne, uwierzytelnianie i procedury odzyskiwania.

### Kanały dystrybucji {#distribution-channels}

Rejestr Omnitron udostępnia publiczne pakiety npm, w tym klienta SSH. GitHub Releases przechowuje zweryfikowany tag, informacje o wydaniu i inwentarz pakietów. Przepis przestrzeni roboczej nie publikuje samodzielnych plików binarnych, obrazów Dockera ani formuł Homebrew.

## Architektura dokumentacji {#future-architecture}

### Lumen i Prism {#planned-enhancements}

Witryna jest budowana za pomocą opublikowanych pakietów Lumen i Prism przypiętych w `website/package.json`. Lumen odpowiada za kompilację Markdown, podświetlanie składni kodu, sprawdzanie linków w korpusie, indeksowanie wyszukiwania i selektywną hydrację React. Prism dostarcza wspólny motyw, kontrolki oraz dostępne prymitywy interakcji.

Xec uruchamia budowanie witryny i weryfikuje publiczny kontrakt tras oraz kotwic. Przykłady na stronie głównej pochodzą z jednego inwentarza źródeł, współdzielonego przez renderowanie po stronie serwera, interaktywne karty, akcje kopiowania i sprawdzenie kompilatora dokumentacji. Natywne polecenie `xec docs check` kompiluje przykłady względem zbudowanych publicznych eksportów przestrzeni roboczej; nie uruchamia ich ani nie podstawia zaślepek API. Testy przeglądarkowe weryfikują wygenerowane strony. [Contributing](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) opisuje zakresowe kontrole oraz rozróżnienie między opublikowanym sterownikiem a kandydującymi deklaracjami przestrzeni roboczej.

Zależności zadań, potoki i orkiestracja przepływów pracy to istniejące możliwości [Ops](../ops/index.md); witryna nie implementuje osobnego silnika zadań.

## Odpowiedzialności architektoniczne {#summary}

Utrzymuj każdą gwarancję przy jej właścicielu. Core zachowuje semantykę tożsamości wykonania, wyniku, strumieni i cyklu życia. Ops komponuje te możliwości w operacje o jawnej polityce awarii i odzyskiwania. CLI udostępnia te operacje ludziom i agentom z natywną walidacją argumentów. Dokumentacja i testy muszą korzystać z tej samej ścieżki publicznej; raportowany sukces musi opisywać zaobserwowany wynik, a nie pominiętą lub niezaimplementowaną operację.


## Zobacz też {#related-documentation}

- [Podstawowe pojęcia](./core-concepts.md).
- [Silnik wykonywania](../core/execution-engine/overview.md).
- [Tworzenie adapterów](../core/execution-engine/adapters/concept.md).
- [Wydajność i optymalizacja](../core/execution-engine/performance/optimization.md).
