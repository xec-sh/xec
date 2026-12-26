---
sidebar_position: 1
title: "Wprowadzenie"
description: "Wybierz CLI Xec, typowane API wykonania, zadania lub orkiestrację dla swojego przepływu pracy"
slug: "/pl/docs/introduction"
locale: "pl"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec przekształca polecenia operacyjne w wielokrotnego użytku przepływy pracy w
TypeScript. Uruchom lokalne sprawdzenie, zweryfikuj kilka hostów SSH, wykonaj
polecenie wewnątrz kontenera albo udostępnij projektowi własne CLI. To samo API
wykonania przenosi wyjście, status wyjścia i błędy pomiędzy tymi celami; nadal
jednak mają znaczenie powłoka celu, uprawnienia i zainstalowane narzędzia.

## Wybierz punkt wejścia {#choose-an-entry-point}

| Twoje zadanie | Użyj | Dlaczego |
| --- | --- | --- |
| Uruchomienie polecenia na hoście, w kontenerze lub w podzie | [Wbudowane polecenia CLI](../commands/overview.md) | Wybierz cel bez pisania programu. |
| Łączenie poleceń z parsowaniem, warunkami lub sprzątaniem | [Skrypty TypeScript](./quick-start.md) | Korzystaj ze zwykłego sterowania przepływem i typowanych wyników wykonania. |
| Wykonywanie poleceń wewnątrz istniejącej aplikacji | [`@xec-sh/core`](../core/execution-engine/overview.md) | Zaimportuj bibliotekę bez konieczności wdrażania całego CLI. |
| Udostępnienie repozytorium nazwanych, powtarzalnych akcji | [Zadania YAML](../configuration/tasks/overview.md) | Przechowuj polecenia i ich parametry w konfiguracji projektu. |
| Zapewnienie opcji, pomocy i przemyślanego interfejsu operatora | [Dynamiczne polecenia projektu](../commands/custom/creating-commands.md) | Rejestruj polecenia w `.xec/commands/`. |
| Koordynowanie grafu zależności, macierzy lub wydania | [Ops](./ecosystem.md) | Komponuj silnik wykonania poprzez dedykowane API orkiestracji. |
| Budowanie aplikacji terminalowej | [Kit](../kit/index.md) | Ponownie wykorzystuj monity, wskaźniki postępu, formatowanie i obsługę klawiatury. |

Są to warstwy komponowalne. Polecenie projektu może wywołać potok Ops, którego
kroki używają Core. Zadanie może wywołać istniejące narzędzie budowania pakietów. Nie
potrzebujesz osobnej implementacji dla terminala, CI oraz agenta AI.

## Zacznij od obserwowalnej operacji {#your-first-script}

W projekcie z zainstalowanym `@xec-sh/core` ten skrypt ESM raportuje bieżącą
rewizję Git oraz niezatwierdzone zmiany:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Uruchom plik TypeScript przez `xec run inspect.ts` lub zaimportuj Core w
istniejącej aplikacji TypeScript. [Szybki start](./quick-start.md) zawiera
kompletną sekwencję instalacji, plików i poleceń.

## Wybierz miejsce wykonania polecenia {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Wykonanie Docker działa wewnątrz kontenera; wykonanie Kubernetes działa wewnątrz
poda. Polecenia takie jak `kubectl rollout` zazwyczaj działają na maszynie operatora
z jego poświadczeniami klastra, a nie wewnątrz poda aplikacji. Zobacz
[cele wykonania](../configuration/targets/overview.md), aby poznać te granice.

## Za co odpowiada Xec {#-architecture}

Xec odpowiada za konstruowanie poleceń, adaptery celów oraz wybrane przez Ciebie
mechanizmy przepływu pracy. Nie wnioskuje polityki wdrażania aplikacji na podstawie
samych poleceń powłoki. Pomyślnie zakończone polecenie samo w sobie nie dowodzi, że
usługa jest gotowa, kopia zapasowa nadaje się do odtworzenia ani że wdrożenie można
wycofać.

Zachowaj odpowiedzialność po właściwej stronie:

- Turbo lub inne narzędzie budowania może odpowiadać za graf zależności pakietów i
  pamięć podręczną budowania.
- Omnitron lub menedżer usług może odpowiadać za cykl życia długotrwałych aplikacji.
- System aprowizacji może odpowiadać za docelowy stan infrastruktury.
- Xec może orkiestrować te narzędzia i uwidaczniać ich rezultaty poprzez jeden
  interfejs projektu.

W przypadku krytycznej zmiany zdefiniuj w przepływie pracy jej cel, oczekiwany stan
początkowy, test akceptacyjny oraz zachowanie odtwarzania. Uzgodnij niepewny zdalny
rezultat przed powtórzeniem efektu. Typy TypeScript i eskejpowanie argumentów
pomagają, ale nie zastępują autoryzacji ani weryfikacji stanu.

## Czytaj dokumentację według celu {#-next-steps}

- [Instalacja](./installation.md) i [szybki start](./quick-start.md): uruchom pierwszy projekt.
- [Podstawowe pojęcia](./core-concepts.md): zrozum wykonanie, cele i rezultaty.
- [Kiedy używać Xec](./when-to-use.md): wybierz właściwą warstwę i granice odpowiedzialności.
- [Projektowanie przepływu pracy w projekcie](../guides/automation/workflow-design.md): rozwiń rozwiązanie od skryptu do interfejsu projektu.
- [Ekosystem pakietów](./ecosystem.md): wybierz API potrzebne Twojej aplikacji.
