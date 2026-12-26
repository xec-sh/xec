---
title: "Struktura pliku konfiguracyjnego"
description: "Pola konfiguracji, kolejność pierwszeństwa źródeł oraz zaimplementowane granice środowiska uruchomieniowego"
slug: "/pl/docs/configuration/config-file"
locale: "pl"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Struktura pliku konfiguracyjnego {#configuration-file-structure}

Plik projektu opisuje wartości wielokrotnego użytku, cele wykonania i zadania.
Wersja formatu to `version: '1.0'`; jest ona niezależna od wersji zainstalowanego
pakietu Xec. Pola `name` i `description` są opcjonalnymi metadanymi.

## Lokalizacja pliku {#file-location}

Począwszy od katalogu roboczego, mechanizm wyszukiwania preferuje najbliższy
katalog nadrzędny zawierający `.xec/config.yaml` lub `.xec/config.yml`, następnie
najbliższy plik `package.json` z polem `workspaces`, a potem najbliższy katalog
główny `.git`. W ostateczności używa bieżącego katalogu roboczego.

W ramach wybranego katalogu głównego pliki `.xec/config.yaml` i `.xec/config.yml`
mają pierwszeństwo przed plikami `xec.yaml` i `xec.yml` na poziomie głównym.
Jeśli katalog roboczy jest inny, jego kandydaci w `.xec` również są sprawdzani
przed plikami na poziomie głównym. Używany jest pierwszy znaleziony plik
projektu; poszczególni kandydaci nie są ze sobą scalani.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Jawna opcja `--config` zastępuje wykrywanie projektu dla polecenia, które ją
obsługuje. Z kolei zmienna `XEC_CONFIG` dodaje plik o wyższym priorytecie do
wykrytej konfiguracji. Żadne z nich nie usuwa warstw globalnej, środowiskowej
ani profilowej.

## Struktura główna {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Format pliku {#file-format}

Używaj formatu YAML w kodowaniu UTF-8 i ujmuj w cudzysłowy wartości, które muszą
pozostać ciągami znaków. Wcięcia o szerokości dwóch spacji zapewniają czytelność
mapowań. Unikaj zduplikowanych kluczy mapowań: nie mogą one reprezentować
odrębnych warstw konfiguracji.

## Zmienne {#variables-section}

Zmienne to dane konfiguracyjne wielokrotnego użytku: ciągi znaków, liczby,
wartości logiczne, tablice i zagnieżdżone obiekty.

### Interpolacja {#variable-interpolation}

| Referencja | Znaczenie |
| --- | --- |
| `${vars.app.name}` lub `${app.name}` | Zmienna konfiguracyjna |
| `${env.HOME}` | Zmienna środowiskowa procesu |
| `${env.DEPLOY_ENV:staging}` | Zmienna środowiskowa z literałową wartością domyślną |
| `${params.message}` | Parametr zadania, rozwiązywany dla danego wywołania |
| `${secrets.api_key}` lub `${secret:api_key}` | Wartość z wybranego dostawcy sekretów |
| `${cmd:git rev-parse --short HEAD}` | Przycięte wyjście `stdout` z polecenia powłoki wykonanego podczas ładowania |

Separatorem wartości domyślnej jest `:`, a nie stosowany w Bashu `:-`.
Nierozwiązana referencja kończy się błędem; nie jest po cichu zastępowana pustą
wartością. Nie nazywaj zmiennej konfiguracyjnej `env`, `params`, `cmd` ani
`secret`, ponieważ są to zarezerwowane przestrzenie nazw.

### Podstawianie poleceń {#command-substitution}

Referencja do polecenia jest konfiguracją wykonywalną. Przed załadowaniem pliku
przejrzyj dokładnie jego treść i zatwierdź go za pomocą mechanizmu
[zaufania konfiguracji](../commands/built-in/config.md#configuration-trust).
Polecenie zakończone niepowodzeniem przerywa ładowanie konfiguracji. Zapis za
pomocą `ConfigurationManager` zachowuje oryginalny szablon zamiast zapisywać na
dysku rozwiązane sekrety lub zawartość `stdout`.

Obecna wersja źródłowa traktuje parametry, nadpisania środowiskowe, sekrety oraz
`stdout` poleceń jako dane końcowe; nie ewaluuje ich rekurencyjnie jako nowych
szablonów. Ta poprawka bezpieczeństwa jest nowsza niż opublikowana wersja
0.12.0. Do czasu aktualizacji nie przekazuj niezaufanych wartości do
interpolowanych definicji poleceń powłoki.

## Cele {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Są to deklaracje; ten przykład nie tworzy samego hosta, kontenera ani poda.
Używaj kwalifikowanych referencji, takich jak `hosts.staging`, gdy inny cel może
mieć taką samą krótką nazwę. W konfiguracji SSH używane jest pole `user`,
natomiast w programistycznym API Core pole to nazywa się `username`. Przed
nawiązaniem połączenia zweryfikuj klucz hosta.

Limit czasu wykonania ustaw w `targets.defaults.timeout` lub w konkretnym
zadaniu. Nie istnieje główne ustawienie wykonania `timeout` ani `XEC_TIMEOUT`.
Domyślne ustawienia specyficzne dla adapterów umieszcza się w
`targets.defaults.ssh`, `.docker` lub `.kubernetes`; obsługiwane pola znajdziesz w
[dokumentacji referencyjnej celów](./targets/overview.md).

## Zadania {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Zadanie wykorzystuje jedno polecenie, jeden skrypt albo listę kroków. Kroki mogą
uruchamiać polecenia, skrypty lub inne nazwane zadanie. Nie należy zakładać
istnienia nieobsługiwanej funkcji na podstawie dowolnego klucza YAML:
harmonogramowanie, buforowanie zadań (caching), hooki zdarzeń i automatyczne
wycofywanie (rollback) nie są zaimplementowane w module wykonawczym zadań
konfiguracji. Obecna wersja źródłowa jawnie odrzuca te akceptowane wcześniej
deklaracje.

Domyślne ustawienia zadań i kroków, równoległe wykonywanie (fan-out), anulowanie
oraz polityki obsługi błędów są szczegółowo opisane w
[przewodniku po zadaniach](./tasks/simple-tasks.md). Bardziej rozbudowany
przepływ pracy można zaimplementować w skrypcie przy użyciu Ops. Polecenie
naprawcze nie stanowi dowodu na to, że odzyskiwanie się powiodło; przed
zgłoszeniem sukcesu zweryfikuj warunek końcowy.

## Profile {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Profil nadpisuje sekcje `vars` oraz `targets`. Wybierz go za pomocą
`XEC_PROFILE=staging`, opcji `profile` w bibliotece lub opcji `--profile`
zadeklarowanej w danym poleceniu CLI. Nie jest to uniwersalna flaga główna;
`xec run` korzysta ze zmiennej `XEC_PROFILE`. Osobny plik
`.xec/profiles/staging.yaml` zawiera bezpośrednio treść profilu, bez otoczki
`profiles:`. Dziedziczone profile muszą istnieć; utrzymuj jawne relacje między
nimi.

## Domyślne opcje poleceń {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

Obecna wersja źródłowa waliduje tę sekcję względem tego samego drzewa opcji
Commander, które parsuje wywołania CLI. Używaj kanonicznych nazw poleceń
(`copy`, a nie `cp`), nazw opcji w formacie camelCase oraz rzeczywistych nazw
zagnieżdżonych podpoleceń. Skonfigurowane wartości nadpisują wartości domyślne
parsera; jawne wartości podane w CLI, w tym `false`, `0` oraz pusty ciąg
znaków, mają pierwszeństwo. Nieznane klucze powodują błąd jeszcze przed
uruchomieniem właściwej operacji.

Polecenia korzystające z tej sekcji to `on`, `in`, `copy`, `forward`, `watch`,
`logs` oraz `docker`. Opcje sterujące wywołaniem, takie jak `config`, `profile`,
`dryRun` i `output`, należy podawać w wierszu poleceń. Nie ma ogólnej sekcji
`commands.defaults`. Te poprawki dotyczące pierwszeństwa i walidacji nie
znajdują się w wersji npm 0.12.0; korzystając z tamtej wersji, przekazuj
kluczowe opcje jawnie i weryfikuj faktyczne zachowanie.

## Skrypty {#scripts-section}

Istniejący schemat zawiera pola `scripts.env`, `scripts.globals` oraz
`scripts.sandbox`, jednak mechanizm ładowania skryptów nie implementuje tych
kontroli. Pole `profile.env` również zasila `scripts.env` i nie stanowi
niezawodnego sposobu konfigurowania procesów. Nie używaj żadnego z nich jako
granicy bezpieczeństwa.

Przekazuj wartości procesów jawnie w skrypcie lub w mapowaniu `env` zadania
bądź celu. Importuj moduły w sposób jawny. Aby zapewnić izolację, użyj
rzeczywistego kontenera lub innej granicy wykonania i zweryfikuj jej ograniczenia.

## Sekrety {#secrets-section}

```yaml
secrets:
  provider: env
```

Zaimplementowani dostawcy to `local`, `env` oraz `git`. Dostawca środowiskowy
domyślnie odczytuje zmienne `SECRET_*`. Dostawca lokalny przechowuje
zaszyfrowane sekrety; jego magazyn skonfigurujesz za pomocą
[polecenia secrets](../commands/built-in/secrets.md). Zadeklarowane nazwy takie
jak `vault`, `aws-secrets`, `1password` i `dotenv` nie mają implementacji i są
odrzucane.

Konfiguracja dostawcy jest wybierana przed ogólną interpolacją zmiennych; nie
zakładaj, że wyrażenie `${...}` wewnątrz konfiguracji dostawcy zostało już
rozwiązane. Przekaż dostawcy konkretną konfigurację wymaganą przez jego API.

## Nieobsługiwane rozszerzenia {#extensions-section}

Opublikowana wersja 0.12.0 akceptowała tablicę `extensions`, ale niczego z niej
nie ładowała. Obecna wersja źródłowa usuwa ten schemat i odrzuca ten klucz przed
inicjalizacją lub podstawianiem poleceń. Umieść natywne polecenie w katalogu
`.xec/commands/`, zaimportuj zwykły pakiet ze skryptu lub zadeklaruj zadania
bezpośrednio. Nie istnieje żaden manifest rozszerzeń ani cykl życia ich
instalacji.

## Kolejność pierwszeństwa konfiguracji {#configuration-precedence}

| Priorytet, od najniższego do najwyższego | Źródło |
| --- | --- |
| 1 | Wbudowane wartości bazowe |
| 2 | Konfiguracja globalna |
| 3 | Plik projektu lub jawny plik `--config` |
| 4 | Dodatkowy plik `XEC_CONFIG` |
| 5 | Nadpisania oparte na ścieżkach `XEC_*` |
| 6 | Aktywny profil |

Na przykład `XEC_VARS_APP_NAME=web` zapisuje ciąg `web` w `vars.app.name`.
Wszystkie znaki podkreślenia rozdzielają komponenty ścieżki; ten mechanizm nie
pozwala zapisać dosłownego podkreślenia w kluczu. Parametry zadań stanowią
odrębne dane wywołania. Obecna wersja źródłowa odrzuca także wykonywalne definicje
zadań i profili dostarczone przez ścieżki środowiskowe zamiast sprawdzonych
plików konfiguracyjnych.

## Walidacja {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI sprawdza konfigurację oraz schemat natywnych opcji domyślnych poleceń. Nie
dowodzi to dostępności zdalnej, poprawności skryptów ani stanu wdrożenia.
Polecenie `doctor` wykonuje jawną edycję: przejrzyj proponowane przez nie zmiany
przed ich zastosowaniem. Nie ma gwarantowanej automatycznej migracji z
wymyślonego starszego formatu konfiguracji.

## Zobacz też {#see-also}

- [Przegląd konfiguracji](./overview.md)
- [CLI konfiguracji](../commands/built-in/config.md)
- [Zmienne](./variables/overview.md)
- [Zadania](./tasks/simple-tasks.md)
- [Cele](./targets/overview.md)
