---
sidebar_position: 1
sidebar_label: "Przegląd"
title: "@xec-sh/ops — Biblioteka operacji DevOps"
description: "Wdrożenia, potoki, przepływy pracy, kontrole kondycji, wykrywanie — wszystko w formie biblioteki"
slug: "/pl/docs/ops"
locale: "pl"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Używaj Ops bezpośrednio w programie Node.js lub importuj te same funkcje w [poleceniu projektu Xec](../guides/automation/workflow-design.md). Umieść dane wejściowe projektu po stronie wywołującego i współdziel implementację między repozytoriami.

## Instalacja {#installation}

Ustaw [rejestr projektu](../introduction/installation.md#project-installation) dla pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Moduły {#modules}

| Moduł | Przeznaczenie | Punkt wejścia |
|--------|---------|-----------|
| [Deploy](./deploy) | Wdrażanie ze strategiami i wycofywaniem zmian | `Deployer` |
| [Pipeline](./pipeline) | Potoki CI/CD z budowaniem macierzowym | `Pipeline` |
| [Workflow](./workflow) | Orkiestracja zadań oparta na DAG | `Workflow` |
| [Health](./health) | Kontrole kondycji HTTP/TCP/poleceń | `HealthChecker` |
| [Discovery](./discovery) | Wykrywanie infrastruktury Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Przygotowywanie niezmiennych pakietów i uzgadnianie publikacji | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Sprawdzanie zbudowanej witryny względem kontraktu tras | `@xec-sh/ops/site` |
| [Audyt zależności](#design-principles) | Sprawdzanie każdego dokumentu lockfile pnpm względem OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Polityki ponowień z wycofywaniem (backoff) | `RetryPolicy` |
| [Config](./config) | Zarządzanie konfiguracją | `ConfigurationManager` |
| [Secrets](./secrets) | Szyfrowane przechowywanie sekretów | `SecretManager` |

## Szybki przykład {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

W przypadku operacji zdalnych jawnie powiąż wykonawcę SSH, Docker lub Kubernetes. Nazwy celów wdrożenia są etykietami; nie zamieniają lokalnego wykonawcy w połączenie zdalne. Zobacz [wiązanie celów wdrożenia](./deploy.md).

## Ponowne użycie operacji projektu {#design-principles}

Dla stałej sekwencji użyj [zadania](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline). Gdy kilka repozytoriów potrzebuje tej samej walidacji, wywołaj jej publiczne API z polecenia projektu. Na przykład to sprawdzenie online odczytuje zatwierdzony plik lockfile pnpm z katalogu roboczego.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

Audyt obejmuje menedżer pakietów oraz pakiety platformowe, nawet jeśli bieżąca maszyna ich nie zainstalowała. Wysyła nazwy i wersje pakietów do OSV. Potwierdź, że jest to dozwolone dla prywatnych nazw pakietów. Znaleziska, niekompletna odpowiedź lub błąd sieci odrzucają operację. W kopii roboczej Xec to sprawdzenie uruchamia `pnpm exec xec verify --audit`.

[Przykład witryny](../guides/automation/workflow-design.md) sprawdza wygenerowany kod HTML w trybie offline. W przypadku wydania przestrzeni roboczej pnpm zadeklaruj przepływ pracy i politykę archiwów jednokrotnie za pomocą [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) z `@xec-sh/cli/release`. Jego implementacja wykorzystuje te same interfejsy API wydań z Ops.

## Współdzielone lokalne pamięci podręczne budowania {#shared-local-build-caches}

`withKernelFileLock` serializuje procesy korzystające z tego samego lokalnego pliku blokady. Obsługuje macOS za pomocą `lockf` oraz Linux za pomocą `flock`. Inne platformy otrzymują jawny błąd.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Katalog nadrzędny musi należeć do bieżącego użytkownika i mieć prywatne uprawnienia. Dowiązania symboliczne, dowiązania twarde do plików blokady oraz pliki z prawem zapisu dla innych użytkowników są odrzucane. Limit czasu pozyskania blokady jest podawany w sekundach. Zero żąda natychmiastowej próby.

Otwarty deskryptor pliku utrzymuje blokadę do momentu zakończenia wywołania zwrotnego. Zakończenie procesu zwalnia ją w jądrze systemu. Pozostaw plik blokady na miejscu między operacjami, aby każdy uczestnik pozyskiwał ten sam i-węzeł (inode). Wynik oraz błąd wywołania zwrotnego są przekazywane wywołującemu.

## Narzędzia skryptowe {#script-utilities}

Skrypty Xec otrzymują te same narzędzia, które udostępnia `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

Od wersji 0.12.0 `which` działa asynchronicznie. Korzysta ze wspólnego silnika wykonywania i zwraca `null` wyłącznie przy potwierdzonym braku polecenia. Błędy wykonania i transportu są przekazywane dalej. `ps` również raportuje błędy poleceń i parsowania swojemu wywołującemu.

`parseArgs` zachowuje argumenty pozycyjne w `_`, wartości zawierające `=`, ujemne wartości liczbowe oraz argumenty po `--`. Jego słownik nie ma prototypu obiektu. Nazwa opcji `_` jest zarezerwowana dla argumentów pozycyjnych. Dla zadeklarowanego schematu opcji oraz grup krótkich opcji użyj `util.parseArgs` z Node.
