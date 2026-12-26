---
title: "Projektowanie przepływu pracy projektu"
description: "Wybierz zadanie lub polecenie, sprawdź wygenerowaną witrynę za pomocą Ops i wykorzystaj ponownie graf budowania przestrzeni roboczej."
slug: "/pl/docs/guides/automation/workflow-design"
locale: "pl"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Projektowanie przepływu pracy projektu {#design-a-project-workflow}

Zacznij od rezultatu, którego potrzebuje programista. W przypadku [sprawdzania katalogu](./first-automation.md) wystarczą jeden test i jedno zadanie. Gdy repozytorium rozrośnie się w przestrzeń roboczą, zachowaj `xec run check` jako punkt wejścia i pozwól narzędziom przestrzeni roboczej decydować, które pakiety przetestować.

## Wybierz punkt wejścia {#choose-an-entry-point}

| Czego potrzebuje projekt | Gdzie to należy umieścić |
| --- | --- |
| Nazwane polecenie z limitem czasu | Zadanie w [`.xec/config.yaml`](../../configuration/overview.md) |
| Proces potomny wewnątrz istniejącej aplikacji lub testu | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| Kod TypeScript wyliczający kolejną akcję na podstawie wyniku | Skrypt uruchamiany przez [`xec run`](../../commands/built-in/run.md) |
| Opcje i pomoc specyficzne dla projektu | [Niestandardowe polecenie](../../commands/custom/creating-commands.md) w `.xec/commands/` |
| Kilka operacji z jawnymi zależnościami | [Potok (pipeline)](../../ops/pipeline.md) lub [przepływ pracy (workflow)](../../ops/workflow.md) |
| Wejście terminala i wskaźniki postępu | [`@xec-sh/kit`](../../kit/index.md) |
| Publikacja pakietów i odzyskiwanie | [Przepływ pracy wydania](../../ops/release.md) |

Wybierz jeden punkt wejścia dla każdego zadania. Jeśli zadanie w konfiguracji może wywołać narzędzie bezpośrednio, skrypt pośredniczący tylko w przekazywaniu argumentów dodaje kolejne miejsce do utrzymania.

## Dodaj polecenie projektu dla istniejącej operacji {#give-an-existing-operation-a-project-command}

Załóżmy, że sklep publikuje przewodnik po produktach. Redaktorzy podglądają lokalną kompilację, a CI sprawdza inny katalog wyjściowy. Projekt dostarcza swoją domenę, wymagane pliki i udokumentowane sekcje. Współdzielony [weryfikator witryny Ops](../../ops/index.md#modules) potrafi już parsować HTML i podążać za lokalnymi odnośnikami.

Po skonfigurowaniu [rejestru projektu](../../introduction/installation.md#project-installation) dodaj `@xec-sh/ops@0.13.10` jako dokładną zależność deweloperską. Utrzymuj `@xec-sh/cli` w tej samej wersji. Zadeklaruj `commander` na potrzeby importu typów, jeśli sprawdzasz typy poleceń projektu. Zapisz poniższy kod jako `.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Na potrzeby krótkiej próby utwórz pusty plik `preview/guide.css` i zapisz poniższy kod jako `preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Oczekuj wyniku `{"pages":1,"anchors":1,"links":2}`. Zmień sam odnośnik na `#missing`. Polecenie musi zakończyć się błędem i wskazać to odwołanie. Przywróć poprawny odnośnik, a następnie skieruj `--output` na właściwą kompilację. Wartość bazowa zlicza zachowane sekcje. Sprawdzanie odnośników obejmuje każdą wyrenderowaną stronę, włącznie z nowymi stronami. Bezwzględne adresy URL wskazujące na inną domenę są pomijane. Zachowaj źródło (origin) i wymagane ścieżki w poleceniu, aby ta sama polityka obowiązywała w CI.

Rejestracja polecenia nie powinna wywoływać żadnych efektów poza zadeklarowaniem jego interfejsu. Odczytuj dane wejściowe i wykonuj sprawdzenia wewnątrz akcji. Dzięki temu `--help` działa na świeżej kopii repozytorium. Jeśli zadanie wymaga kilku stałych sprawdzeń, wywołaj polecenie z jednego [zadania](./ci-cd-pipelines.md#simple-build-pipeline) za pomocą `command: xec check-site --output build` po kroku budowania.

## Oddziel wykonanie od miejsca docelowego {#separate-execution-from-destination}

CLI uruchamia skrypt TypeScript lokalnie. Cel określa miejsce, w którym uruchamia się polecenie Xec. Lokalny odczyt pliku nadal korzysta z systemu plików hosta CLI.

| Miejsce docelowe | Co sprawdzić przed uruchomieniem |
| --- | --- |
| Lokalne | Katalog roboczy, uprawnienia i dostępne pliki wykonywalne |
| SSH | Tożsamość hosta, poświadczenia i ścieżka do zdalnych danych wejściowych |
| Docker | Dostęp do demona, zawartość obrazu i zamontowane pliki |
| Kubernetes | Kontekst, przestrzeń nazw, pod, kontener i uprawnienia |

Na przykład test w kontenerze potrzebuje kopii lub zamontowania tego samego katalogu, z którego korzysta lokalne sprawdzenie. Porównaj rewizję danych wejściowych przed analizowaniem rozbieżnych wyników testów.

## Zostaw graf budowania tam, gdzie jego miejsce {#keep-the-build-graph-where-it-belongs}

Załóżmy, że repozytorium używa już Turbo. Jego plik `turbo.json` definiuje zadania `build` i `test`, w tym to, które testy wymagają skompilowanych zależności. Zastąp pojedyncze zadanie projektu w `.xec/config.yaml` poniższym zadaniem przestrzeni roboczej.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Najpierw zainstaluj zależności z pliku blokady. Następnie programiści i CI uruchamiają `pnpm exec xec run check`. Turbo planuje pracę pakietów i ponownie wykorzystuje wyniki na podstawie zadeklarowanych danych wejściowych. Skrypty pakietów, takie jak `test`, powinny koncentrować się na pojedynczym pakiecie. Wywołanie głównego sprawdzenia z testu pakietu uruchomiłoby cały graf ponownie.

## Macierze i pamięć podręczna mają różne zadania {#matrices-and-caches-have-different-jobs}

Macierz wymienia kombinacje do przetestowania. Wiersz oznaczony `node: 24` wymaga agenta wykonawczego lub obrazu, który rzeczywiście udostępnia Node 24. Niech CI wybiera każde środowisko uruchomieniowe i rejestruje `node --version` wraz z wynikiem.

Pamięć podręczna budowania przywraca artefakty. Uwzględnij dane wejściowe wpływające na wynik, takie jak wersja kompilatora. Sam zbuforowany wynik procesu nie przywróci brakującego katalogu `dist/`.

## Zaprojektuj obsługę awarii przed wdrożeniem {#design-failure-before-deployment}

1. Doprowadź do niepowodzenia testu i zweryfikuj, że wdrożenie nigdy się nie rozpoczyna.
2. Nałóż limit na pracę współbieżną. Poczekaj, aż rozpoczęte zadania się zakończą lub zatrzymają, zanim wyczyścisz ich współdzielony katalog.
3. Jeśli zdalne polecenie przekroczy limit czasu, sprawdź miejsce docelowe. Operacja mogła się zakończyć już po zamknięciu połączenia.
4. Dopasuj wdrożony artefakt do przejrzanej rewizji przed ponowieniem lub wycofaniem. Jeśli nie potrafisz ustalić, która rewizja jest aktywna, zatrzymaj się i zgłoś niepewny wynik.
