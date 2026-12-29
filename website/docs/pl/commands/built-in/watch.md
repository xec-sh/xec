---
title: "watch"
description: "Obserwuj wskazane katalogi i uruchamiaj polecenia, zadania lub skrypty"
slug: "/pl/docs/commands/built-in/watch"
locale: "pl"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Obserwuj pliki na celu lokalnym, SSH, Docker lub Kubernetes i uruchamiaj akcję po wykryciu zmian. Używaj małego katalogu źródłowego zamiast całej kopii roboczej, gdy wygenerowane pliki i zależności nie są istotne.

## Składnia {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Argumenty {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` lub `pods.name`.
- `[paths...]`: katalogi do obserwacji; domyślnie bieżący katalog.

## Opcje {#options}

| Opcja | Znaczenie |
| --- | --- |
| `--command <command>` | Wykonaj polecenie powłoki na wybranym celu. |
| `--task <task>` | Uruchom skonfigurowane zadanie Xec. |
| `--script <script>` | Wykonaj skrypt JavaScript lub TypeScript przez Xec. |
| `--pattern <pattern>` | Uwzględnij wzorzec nazwy bazowej pliku; opcję można powtarzać. |
| `--exclude <pattern>` | Wyklucz ścieżki; semantyka zależy od celu (opis poniżej). |
| `-d, --debounce <ms>` | Opóźnij akcję po serii zmian; domyślnie `300`. |
| `--initial` | Uruchom raz po osiągnięciu gotowości przez obserwator. |
| `--poll` | Użyj odpytywania systemu plików dla celu **local**. |
| `--interval <ms>` | Interwał odpytywania lokalnego lub zdalnego mechanizmu rezerwowego; domyślnie `1000`. |
| `-p, --profile <profile>` | Wybierz profil konfiguracji. |
| `-i, --interactive` | Poproś o wskazanie celu, ścieżek i akcji. |
| `-c, --config <path>` | Wybierz plik konfiguracyjny. |
| `--dry-run` | Wypisz wybrany cel, ścieżki i akcję bez ich uruchamiania. |
| `--quiet`, `--verbose` | Steruj wyjściem diagnostycznym. |

Podaj jedną akcję: `--command`, `--task` lub `--script`.

## Przykłady {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Składnia wzorców {#pattern-syntax}

`--pattern` dopasowuje **nazwę bazową pliku**, a nie pełną ścieżkę względną. Używaj prostych wzorców `*` oraz `?`, na przykład `*.ts` lub `config?.json`. Powtarzaj tę opcję dla wielu typów plików. Rozwijanie nawiasów klamrowych oraz rekurencyjne wzorce glob ścieżek nie są obsługiwanym kontraktem dopasowywania.

W aktualnym kodzie źródłowym wszystkie znaki interpunkcyjne poza `*` i `?` są dopasowywane dosłownie. Na przykład wzorzec `*.ts` pasuje do nazwy `report.ts` i pomija `reports`.

Lokalna ścieżka pozycyjna taka jak `src/**/*.ts` wybiera katalog główny obserwacji `src` i rekurencyjnie dopasowuje jego końcowy segment nazwy bazowej. Zalecamy podanie jawnego katalogu głównego oraz `--pattern '*.ts'`; dzięki temu skanowany zakres pozostaje przejrzysty.

## Wzorce wykluczeń {#exclude-patterns}

W przypadku obserwacji lokalnej wykluczenia są dosłownymi fragmentami ścieżki. Użyj `node_modules`, `.git`, `dist` lub `.test.`; `**/*.test.*` nie jest lokalnym wzorcem glob wykluczeń.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Na celach zdalnych wykluczenia są przekazywane do `inotifywait --exclude`, którego mechanizm dopasowywania korzysta z wyrażeń regularnych. Zdalny mechanizm rezerwowy oparty na `stat` nie zapewnia zdarzeń wykluczeń dla pojedynczych plików.

## Typy akcji {#action-types}

Polecenia są wykonywane na wybranym celu. Skrypty korzystają z mechanizmu wczytywania skryptów Xec z wybranym celem i silnikiem wykonywania w swoim kontekście. Zadania wykorzystują definicję zadania skonfigurowaną w projekcie. Nieudana akcja jest raportowana, a obserwacja jest kontynuowana.

## Debouncing {#debouncing}

Zmiany zachodzące w przedziale wyciszenia są łączone w jedną zaplanowaną akcję. Dłuższy interwał ogranicza nakład pracy podczas zapisywania kilku plików:

```bash
xec watch local src --task build --debounce 1000
```

Debouncing nie jest harmonogramem budowania: późniejsza zmiana może uruchomić akcję, gdy poprzednia akcja nadal działa. Przepływy pracy, które muszą serializować lub koordynować budowanie, powinny realizować tę politykę za pomocą [API workflow pakietu Ops](../../ops/workflow.md).

## Odpytywanie a natywne mechanizmy obserwacji {#polling-vs-native-watchers}

Natywna obserwacja lokalna używa `fs.watch` z Node i zależy od powiadomień systemu operacyjnego. Wybierz `--poll` dla systemów plików, w których te powiadomienia są zawodne. Odpytywanie skanuje wybrane katalogi główne co ustalony interwał i obserwuje tożsamość pliku, rozmiar oraz metadane modyfikacji; potrafi wykryć atomowe podmiany nawet wtedy, gdy program zapisujący zachowuje czas modyfikacji.

Odpytywanie wymaga pracy systemu plików proporcjonalnej do liczby wybranych plików. Nie wykrywa zmian utworzonych i całkowicie usuniętych między dwoma skanowaniami. Żaden z trybów nie jest trwałym dziennikiem zdarzeń.

## Implementacja zdalnej obserwacji {#remote-watching-implementation}

Cele SSH, Docker oraz Kubernetes uruchamiają `inotifywait` poprzez wykonywanie poleceń danego celu. Gdy to narzędzie jest niedostępne, zdalna powłoka przełącza się na porównywanie maksymalnego czasu modyfikacji pliku. `--interval` jest zaokrąglany do pełnych sekund, z minimum wynoszącym jedną sekundę. Obsługiwane są warianty `stat` z GNU oraz BSD.

Ten mechanizm rezerwowy raportuje zmiany na poziomie katalogu, a nie bezstratną sekwencję dodań i usunięć plików; zmiana, która nie zmienia maksymalnego czasu modyfikacji, może nie zostać wykryta. `--poll` wybiera lokalny backend FileWatcher i nie wymusza innego transportu zdalnego. Nie ma gwarancji automatycznego ponownego połączenia, gdy zdalny proces obserwacji lub połączenie zawiedzie.

## Obsługa błędów {#error-handling}

Lokalny obserwator osiąga gotowość dopiero wtedy, gdy wszystkie katalogi główne zostaną przyjęte. Brakujące lub nieczytelne katalogi główne kończą się błędem przed komunikatem o gotowości lub początkową akcją. Późniejszy błąd obserwatora lub nieoczekiwane zamknięcie przerywa polecenie pierwszoplanowe i zwalnia zasoby obserwacji. Błędy samych akcji są traktowane osobno: są logowane, a obserwator nadal monitoruje zmiany.

## Obsługa sygnałów {#signal-handling}

Pierwszy sygnał `SIGINT` lub `SIGTERM` anuluje polecenie i czeka na zakończenie jego własnych akcji oraz posprzątanie obserwatora. Xec raportuje czas trwania czyszczenia. Drugi sygnał zakończenia jawnie wymusza wyjście; może pozostawić czyszczenie niekompletne. Nie ma procedury obsługi `SIGUSR1` do przeładowania konfiguracji.

## Kody zakończenia {#exit-codes}

Kod zakończenia wynosi `130` po `SIGINT` i `143` po `SIGTERM`. Pomyślne uruchomienie próbne zwraca `0`; błędy konfiguracji obserwatora lub błędy w czasie wykonywania korzystają ze wspólnych [kodów zakończenia CLI](../cli-reference.md#exit-codes), w tym `10` dla brakującej ścieżki oraz `11` dla odmowy dostępu.

## Konfiguracja {#configuration}

Domyślne ustawienia polecenia należą do sekcji `commands.watch` w `.xec/config.yaml`:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Programowa obserwacja zmian {#programmatic-watching}

Wspólny obserwator jest dostępny w `@xec-sh/loader/watch`. Jego ustawienia domyślne różnią się od CLI: opóźnienie `200` ms, tylko rozszerzenia skryptów oraz wykluczenia dla `node_modules`, `.git`, `dist`, `coverage` i `.turbo`. Ustaw `extensions: []`, aby obserwować każdy typ pliku. `ignore` zawiera dosłowne fragmenty ścieżek.

W aktualnym kodzie źródłowym zarówno obserwator natywny, jak i okresowe odpytywanie dopasowują te fragmenty do ścieżek względem każdego wybranego katalogu głównego. Jeśli wskażesz wprost `dist/src`, filtry domyślne uwzględnią `dist/src/index.ts` i nadal będą wykluczać `dist/src/dist/generated.ts`.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Podłącz nasłuchiwacze przed wywołaniem `start()`. `ready` oznacza, że każdy wybrany katalog główny jest obserwowany; `error` zamyka obserwator, a `close` raportuje tę granicę cyklu życia. Zdarzenia zawierają bezwzględną ścieżkę `path` oraz `relativePath` względną wobec katalogu głównego obserwacji. `persistent` ma domyślnie wartość `true`; użyj `false` wyłącznie dla obserwatora w tle, który nie może podtrzymywać działania procesu. `close()` jest idempotentne. Uruchomienie już działającego obserwatora nie tworzy duplikatu subskrypcji; zamkniętego obserwatora nie można uruchomić ponownie.

Wywołujący odpowiada za ewentualne początkowe budowanie. Obserwator nie syntetyzuje początkowej zmiany pliku ani nie serializuje asynchronicznych procedur obsługi zdarzeń.

## Powiązane polecenia {#related-commands}

- [run](run.md): wykonywanie skryptów i zadań.
- [on](on.md): wykonywanie poleceń na hostach SSH.
- [in](in.md): wykonywanie poleceń w kontenerach lub podach.
- [logs](logs.md): przeglądanie logów celów.
