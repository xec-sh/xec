---
title: "Walidacja konfiguracji"
description: "Sprawdzaj konfigurację, rozumiej wyniki i dodawaj jawne kontrole wstępne bez wykonywania wdrożenia."
slug: "/pl/docs/configuration/advanced/validation"
locale: "pl"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Walidacja konfiguracji {#configuration-validation}

Sprawdź konfigurację przed uruchomieniem operacji. Rozdziel trzy pytania: czy dokument daje się wczytać, czy jego konfiguracja jest obsługiwana oraz czy zamierzony cel potrafi wykonać daną operację? Pomyślna weryfikacja konfiguracji odpowiada wyłącznie za kontrole, które faktycznie przeprowadziła — nie jest potwierdzeniem wdrożenia.

:::warning Ograniczenie Xec 0.13.0
CLI może zgłosić prawidłową konfigurację domyślną po tym, jak nieprawidłowo sformatowany plik YAML został pominięty przez nieścisły loader. Nie używaj samego polecenia `xec config validate` jako mechanizmu dopuszczającego działającego w trybie fail-closed dla niezaufanego lub świeżo edytowanego pliku. Poniższa jawna kontrola ścisła po stronie biblioteki odrzuca błędy ładowania. To ograniczenie pozostaje obecne w wersji 0.13.0. Następne wydanie odrzuca uszkodzone lub nieczytelne pliki konfiguracyjne w każdym trybie loadera oraz odrzuca brakujący plik wskazany jawnie. Opcjonalne ścieżki wykrywania mogą nadal być nieobecne. Do czasu zainstalowania tamtego wydania używaj poniższej kontroli ścisłej.
:::

## Co podlega sprawdzeniu {#validation-levels}

| Warstwa | Co sprawdza | Czego nie ustala |
| --- | --- | --- |
| Ładowanie | Parsowanie YAML, wybór źródła, rozwiązywanie profili i interpolacja wartości | Że każdy oczekiwany plik został wczytany przez nieścisły kod wywołujący |
| Konfiguracja | Składnia wersji, pola celów, definicje zadań, dziedziczenie profili, obsługiwani dostawcy sekretów i domyślne ustawienia poleceń CLI | Zdalnej łączności ani gotowości aplikacji |
| Kontrola wstępna operacji | Kontrole jawnie zaimplementowane przez Twoje zadanie lub aplikację | Automatycznego wycofania zmian, wykonania dokładnie raz ani uprawnień do modyfikacji celu |

Walidacja może wczytywać konfigurację. Zapisane w niej wyrażenie `${cmd:...}` jest wykonywalnym kodem, a dostawcy sekretów mogą odczytywać stan zewnętrzny. Użyj `evaluateCommands: false` w kontroli bibliotecznej, która musi odmawiać wykonania takich ewaluacji. Odmowa oznacza, że w ramach tej polityki nie udało się ustalić danej wartości.

### Walidacja schematu {#1-schema-validation}
Walidator sprawdza obsługiwane pola konfiguracji. Nie gwarantuje pełnej weryfikacji JSON Schema dla każdej dowolnej wartości w sekcji `vars`.

### Walidacja semantyczna {#2-semantic-validation}
Parsowanie zadań, dziedziczenie profili oraz schematy domyślnych ustawień poleceń zapewniają różne rodzaje kontroli. Brakujące wartości czasu wykonania lub rozwiązywanie celów mogą mimo to zakończyć się błędem później, podczas wykonywania.

### Walidacja w czasie wykonania {#3-runtime-validation}
Uruchamiaj jawne, ograniczone sondy względem zamierzonego celu. Sama walidacja konfiguracji nie przeprowadza zdalnego testu gotowości.

## Struktura konfiguracji {#configuration-schema}

### Struktura {#schema-structure}
Konfiguracja zawiera pole `version` oraz opcjonalne sekcje `vars`, `targets`, `tasks`, `profiles`, `scripts`, `commands` i `secrets`. Zobacz [referencję pliku konfiguracyjnego](../config-file.md), aby poznać każdy obsługiwany kontrakt.

### Typy {#type-validation}
Zachowuj poprawne typowanie liczb i wartości logicznych w YAML. Nadpisania ze zmiennych środowiskowych są łańcuchami znaków; waliduj konwersje specyficzne dla aplikacji zamiast zakładać automatyczne rzutowanie.

## Inspekcja konfiguracji {#validation-commands}

### Podstawowa walidacja {#basic-validation}

Uruchom poniższe polecenia w projekcie ze sprawdzoną konfiguracją:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

Flaga `--config` wybiera plik, a `--profile` wybiera środowisko. `tasks validate` sprawdza definicje zadań, nie uruchamia ich. Polecenie `config validate` nie ma opcji `--runtime`, `--strict`, `--targets`, `--errors-only` ani `--report`. Użyj `xec config --help` oraz pomocy podpoleceń, aby sprawdzić schemat zainstalowanego polecenia.

### Szczegółowa walidacja {#detailed-validation}
Wynik JSON rozdziela błędy i ostrzeżenia. Korzysta z tej samej ścieżki walidacji co wyjście czytelne dla człowieka i ma te same ograniczenia.

Rozwiązane wartości sprawdzaj osobno:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

Rozwiązana konfiguracja może zawierać wartości wrażliwe. Unikaj zbierania całej konfiguracji we współdzielonym logu CI; wybieraj wyłącznie pola potrzebne do diagnozy.

### Walidacja selektywna {#selective-validation}
`config tasks validate` sprawdza definicje zadań. Dla innej sekcji wybierz ją za pomocą `config list --path` i dodaj typowaną kontrolę z aplikacji będącej jej właścicielem; nie ma ogólnego przełącznika walidacji `--targets` ani `--variables`.

## Jawne odrzucanie błędów ładowania {#custom-validation}

### Skrypty walidacyjne {#validation-scripts}

Zainstaluj `@xec-sh/ops` jako przypiętą zależność projektu. Zapisz poniższy kod jako `.xec/check-config.ts` i uruchom `pnpm exec xec run .xec/check-config.ts`:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Brakujący lub uszkodzony wskazany plik powoduje odrzucenie. Ścisłe ładowanie odrzuca zarówno ostrzeżenia walidacji, jak i błędy. Ta kontrola z biblioteki Ops nie zastępuje walidacji opcji wbudowanych poleceń po stronie CLI; stosuj obie, gdy konfiguracja deklaruje `commands`. Jeśli walidacja potrzebuje sekretu lub wykonywalnego dostawcy, jawnie określ jego dozwolony zakres zamiast podstawiać pustą wartość.

### Walidacja przed wykonaniem {#pre-execution-validation}

Zadanie skryptowe w YAML odwołuje się do tego pliku; nie zawiera kodu JavaScript inline:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Reguły aplikacji {#validation-rules}

Użyj jawnego pierwszego kroku jako kontroli wstępnej. Pola zadań `hooks`, `dependsOn`, `schedule` ani dowolne reguły `validation` nie są zaimplementowane. Do grafów zależności używaj [Pipeline API](../../ops/pipeline.md); dla reguł specyficznych dla aplikacji napisz typowaną funkcję wywoływaną przez zadanie.

## Diagnozowanie odrzuconej konfiguracji {#common-validation-errors}

| Diagnoza | Co sprawdzić |
| --- | --- |
| Błąd ładowania YAML | Składnię oraz dokładny plik wybrany przez `--config` lub `configFilePath` |
| Brakująca lub nieprawidłowa wersja | Pole `version` konfiguracji, np. `"1.0"`; jest to wartość niezależna od wersji pakietu Xec |
| Nieprawidłowy port SSH | Liczbę z zakresu od 1 do 65535 |
| Brakujące odwołanie do kontenera lub poda | Pola celu `container`/`image` lub `pod`/`selector` |
| Nieprawidłowe zadanie | Dokładnie jedno z pól: `command`, `script` lub `steps`, oraz obsługiwane pola zadania |
| Błąd dziedziczenia profilu | Czy wskazany profil bazowy istnieje i czy dziedziczenie jest acykliczne |
| Nieobsługiwany dostawca sekretów | Zaimplementowanego dostawcę: `local`, `env` lub `git` |
| Nieprawidłowa wartość domyślna polecenia | Nazwę i typ opcji w rzeczywistym schemacie CLI tego polecenia |

### Brakujące pola wymagane {#missing-required-fields}
Zwaliduj konfigurację wynikową i potwierdź, że wczytano właściwe źródło. Wartości domyślne mogą dostarczać dane; ich obecność nie dowodzi, że zadeklarował je plik.

### Nieprawidłowe odwołania {#invalid-references}
Sprawdź identyfikator celu lub zagnieżdżonego zadania względem właściwej konfiguracji. Sama poprawna struktura nie dowodzi istnienia zasobu zdalnego.

### Zależności cykliczne {#circular-dependencies}
Usuń cykle w dziedziczeniu profili i zagnieżdżonych wywołaniach zadań. Dla grafu zależności DAG użyj Pipeline API zamiast nieobsługiwanych pól `dependsOn` w krokach zadań.

### Niezgodność typów {#type-mismatches}
Używaj zadeklarowanego typu parametru zadania i jawnie konwertuj dane zewnętrzne. Łańcuch znaków taki jak `"8080"` nie jest automatycznie wartością portu na poziomie aplikacji.

Zmienne to dane, a nie deklaracja schematu: zdefiniowanie `vars.port` nie ustanawia minimum, maksimum ani reguły biznesowej. Deklaruj typy parametrów zadań tam, gdzie ma to zastosowanie, a ograniczenia domenowe waliduj w kodzie. Dla niezdefiniowanych wartości stosuj przemyślaną wartość domyślną tylko wtedy, gdy ma ona prawidłowe znaczenie operacyjne.

## Zmienne {#variable-validation}

### Niezdefiniowane zmienne {#undefined-variables}
Podawaj wymagane wartości jawnie. Wartość domyślna powinna oznaczać prawidłowy wybór, a nie ukrywać brakujące dane uwierzytelniające, cel czy tożsamość wydania.

### Rozwiązywanie wartości {#variable-resolution}
Użyj `config get vars.NAME` dla wybranej wartości. Parametry zadań są rozwiązywane w kontekście wywołania; inspekcja samej definicji nie dostarcza jej danych wejściowych czasu wykonania.

### Odwołania cykliczne {#circular-references}
Utrzymuj acykliczność zapisanych odwołań do zmiennych. Kontrola bezpośrednich odwołań do samego siebie w walidatorze nie dowodzi, że każdy możliwy graf interpolacji rozwiąże się poprawnie.

## Cele {#target-validation}

### Łączność {#connectivity-testing}
Wybierz jawnie sondę tylko do odczytu oraz limit czasu. Pomyślna sonda dowodzi jedynie możliwości i stanu celu zaobserwowanych w tamtym momencie.

### SSH {#ssh-target-validation}
Schemat sprawdza hosta i port. Uwierzytelnianie, zaufanie do klucza hosta oraz uprawnienia do poleceń są ustalane przez operację SSH, a nie przez walidację YAML.

### Docker {#docker-target-validation}
Zadeklaruj kontener lub obraz oraz poprawnie otypowane listy wolumenów/portów. Adapter Docker odpowiada za inwentarz, błędy demona i gotowość; walidacja nie pobiera obrazów.

### Kubernetes {#kubernetes-target-validation}
Zadeklaruj pod lub selektor oraz zamierzoną przestrzeń nazw/kontekst. Operacja Kubernetes ustanawia dostęp do klastra, wybór zasobów i uprawnienia.

## Zadania {#task-validation}

### Forma wykonania {#task-structure}
Każde zadanie wybiera jedną formę: polecenie, ścieżkę do skryptu albo listę kroków. Nieobsługiwane pola wykonywalne są odrzucane, a nie traktowane jako dostępne możliwości.

### Zależności kroków {#step-dependencies}
Używaj uporządkowanych kroków lub ograniczonego trybu równoległego zadania. Krok YAML nie ma kontraktu DAG `dependsOn`; zapewnia go osobne Pipeline API.

### Parametry {#parameter-validation}
Deklaruj `required`, `type` oraz odpowiednie ograniczenia, takie jak wyliczenie `values` lub zakres liczbowy `min`/`max`. Międzypolowe reguły biznesowe sprawdzaj w funkcji będącej właścicielem operacji.

## Profile {#profile-validation}

### Łańcuch dziedziczenia {#inheritance-chain}
Utrzymuj zdefiniowany profil bazowy i acykliczny łańcuch `extends`. Waliduj profil faktycznie wybrany przez operatora, włącznie z osobnymi plikami profili.

### Scalanie {#profile-merging}
Użyj `config --profile staging view`, aby podejrzeć wybrany widok wynikowy. Profile nadpisują konfigurację projektową i pochodzącą ze środowiska w tym loaderze; zobacz [kolejność źródeł konfiguracji](../../ops/config.md#config-sources-priority-order).

## Sprawdzanie docelowego środowiska {#environment-validation}

### Kontrole środowiska {#environment-checks}

Walidacja konfiguracji nie łączy się z serwerami SSH, nie pobiera obrazów Docker, nie odpytuje Kubernetesa ani nie sprawdza kondycji aplikacji. Dodawaj kontrole tylko do odczytu z użyciem tego samego jawnego celu, który wykona operację. Na przykład po przejrzeniu i zapisaniu klucza hosta SSH:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Ten samodzielny skrypt zwalnia swój domyślny silnik w bloku `finally`. We współdzielonej aplikacji cyklem jego zwalniania zarządza właściciel tego silnika. Sonduj wyłącznie możliwości potrzebne danej operacji. Osiągalny serwer nie oznacza wolnego miejsca na dysku, wystarczających uprawnień ani sprawnej usługi; ustal te fakty przez właściwe API aplikacji. Niepowodzenie sondy nie może powodować przełączenia na wykonanie lokalne.

### Kontrole zasobów {#resource-validation}
Mierz wymagane miejsce na dysku, pamięć lub wydajność usługi za pośrednictwem zwykłego API celu. Nie używaj zasobów maszyny lokalnej jako dowodu dla celu zdalnego.

## Automatyzacja i raporty {#continuous-validation}

### Informacja zwrotna przed zatwierdzeniem {#pre-commit-hooks}
Kontrola pre-commit może skrócić pętlę informacji zwrotnej po edycji. Ogranicz ją do zmienionych danych wejściowych; jej sukces nie autoryzuje późniejszego wdrożenia.

### Integracja z CI {#cicd-integration}

Uruchom jawną kontrolę ścisłą i kontrole objętych zmianą projektów przed wykonaniem mutacji. Przypnij CLI i biblioteki w pliku lockfile, instaluj zamrożone zależności i wykorzystuj ponownie pomyślne wyniki tylko dla dokładnie tych danych wejściowych, które sprawdziły. Kontrola pre-commit jest użyteczną informacją zwrotną; decyzję o dopuszczeniu nadal podejmuje ścieżka wdrożenia.

### Akceptacja operacji {#automated-testing}
Sprawdzaj ścieżki błędów równie dokładnie jak sukcesy: brakujące pliki, uszkodzony YAML, nieobsługiwane pola zadań, odrzucone zaufanie oraz niedostępne cele. Używaj jednorazowych środowisk testowych; testy konfiguracji nie mogą wdrażać na produkcję jako skutek uboczny.

### Ustrukturyzowany wynik CLI {#validation-reports}

#### Zapisywanie raportu {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Pola wyniku {#report-format}

Wynik ma następujący kształt:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

CLI ustawia niezerowy kod wyjścia dla zgłoszonych błędów. Ostrzeżenia są oddzielone od błędów. Zachowuj kod wyjścia i diagnostykę; nigdy nie wnioskuj o sukcesie na podstawie samego istnienia pliku wyjściowego. Powyższe ograniczenie loadera w 0.13.0 dotyczy także tego wyniku JSON. Nie ma wbudowanego raportu HTML ani niejawnego testu łączności.

## Polityka walidacji {#best-practices}

### Walidacja na granicy wejścia {#1-validate-early-and-often}
Odrzucaj nieprawidłowe dane wejściowe przed wywołaniem efektu, a następnie przekazuj zwalidowane wartości do operacji zamiast ponownie parsować inne dane później.

### Użycie jawnego trybu ścisłego {#2-use-strict-mode}
W wersji 0.13.0 używaj powyższej kontroli bibliotecznej wszędzie tam, gdzie pominięty plik musi powodować twardy błąd. Nie istnieje odpowiednik w CLI typu `config validate --strict`.

### Zapewnienie powtarzalności kontroli {#3-automate-validation}
Przypinaj zestaw narzędzi i zależności. Wiąż możliwe do ponownego wykorzystania wyniki akceptacji z rzeczywistymi tożsamościami konfiguracji i artefaktów, a nie tylko ze znacznikiem czasu.

### Dokumentowanie każdej reguły {#4-document-validation-rules}
Opisz błąd i działanie naprawcze obok zadania lub API będącego jego właścicielem. Nie deklaruj dowolnych danych w `vars.validation` jako wykonywalnej polityki.

### Rozdzielenie kontroli statycznych i na żywo {#5-progressive-validation}
Uruchamiaj kontrole statyczne podczas przygotowania. Zmienny stan celu sprawdzaj bezpośrednio przed operacją, która od niego zależy, bez powtarzania niezmienionych budowań ani testów.

## Rozwiązywanie problemów {#troubleshooting}

### Lokalizowanie przyczyny błędu {#validation-failures}

Najpierw potwierdź zainstalowaną wersję, wybrany plik i aktywny profil. Sprowadź błąd do właściwej warstwy: ładowanie YAML, walidacja konfiguracji, rozwiązywanie celu, a następnie wykonanie operacji. Podgląd nie uruchamia operacji i nie może potwierdzić jej wyniku w czasie wykonania. Nie umieszczaj sekretów w załącznikach diagnostycznych.

### Poprawianie właściwego źródła wejściowego {#common-solutions}
Popraw wskazany dokument, cel lub parametr. Nie ponawiaj mutacji, aby sprawdzić, czy błąd konfiguracji zniknął, i nie uciszaj ostrzeżeń ładowania.

## Zastosowanie wyniku {#next-steps}
Przejdź dalej tylko wtedy, gdy wymagane dane wejściowe i obserwacje celu zostały ustalone. Zachowaj jawną decyzję dotyczącą odzyskiwania dla nieznanych wyników operacji; pomyślna walidacja nie zamienia niepotwierdzonego wdrożenia w znaną porażkę.

## Zobacz także {#see-also}

- [Źródła i pola konfiguracji](../config-file.md)
- [Polecenia konfiguracji w CLI](../../commands/built-in/config.md)
- [Zadania i ograniczenia ich wykonywania](../tasks/overview.md)
- [Wartości środowiskowe](../variables/environment.md)
- [Rozwiązywanie problemów z konfiguracją](./troubleshooting.md)
