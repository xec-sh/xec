---
title: "config"
description: "Przeglądanie i edycja konfiguracji projektu, celów, zmiennych oraz zadań"
slug: "/pl/docs/commands/built-in/config"
locale: "pl"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` edytuje konfigurację projektu za pomocą tego samego mechanizmu wczytywania, schematu i definicji celów, które są używane podczas wykonywania poleceń. Zmiany zachowują komentarze oraz niepowiązane ustawienia w pliku projektu.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Odczyt konfiguracji {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` odczytuje rozwiązaną konfigurację. `--path` wybiera zagnieżdżone poddrzewo. `list` akceptuje również flagę `--json`. `get` wybiera pojedynczą wartość przy użyciu notacji kropkowej. `view --defaults` wyróżnia odziedziczone wartości domyślne w widoku czytelnym dla człowieka.

## Edycja wartości {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Wartości pozostają ciągami znaków, chyba że flaga `--json` parsuje wartość JSON. `set` oraz `unset` akceptują `--dry-run`, aby wyświetlić proponowaną zmianę bez modyfikowania pliku. Edycja zmienia dokument projektu i zachowuje odziedziczoną konfigurację w jej oryginalnym źródle.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Edycja interaktywna {#interactive-editing}

Uruchom `xec config` w terminalu, aby przeglądać cele, zmienne, zadania, wartości domyślne oraz ustawienia niestandardowe. Edytor interaktywny korzysta z monitów Kit. Anulowanie kończy bieżącą edycję przed jej zatwierdzeniem.

Polecenia interaktywne wymagają zarówno wejścia, jak i wyjścia terminala. Środowiska CI, przekierowane wejście, flaga `--quiet` oraz tryby wyjścia maszynowego wymagają jawnych argumentów dla operacji, które je obsługują.

## Cele {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` pyta o hosta SSH, kontener Docker lub poda Kubernetes wraz z jego ustawieniami połączenia. `edit` otwiera wskazaną definicję. Kwalifikowany identyfikator wybiera dokładny wpis, taki jak `hosts.staging` lub `containers.worker`. Sama nazwa jest akceptowana, gdy jednoznacznie wskazuje jedną definicję.

`delete` prosi o potwierdzenie. `--force` jawnie potwierdza usunięcie wskazanej definicji na potrzeby automatyzacji. `add`, `edit` oraz `delete` obsługują `--dry-run`.

## Zmienne {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Podanie wartości dla `vars set` zapisuje ją bezpośrednio, włącznie z pustym ciągiem znaków. Pominięcie wartości otwiera monit. Nazwy zmiennych używają wielkich liter, cyfr oraz podkreśleń, zaczynając od litery lub podkreślenia.

`import` wczytuje przypisania ze wskazanego pliku `.env`. `export` zapisuje bieżące zmienne do wskazanego pliku. Zapisane referencje `$secret:` są emitowane jako komentarze kierujące czytelnika do `xec secrets get`.

`vars delete` wymaga potwierdzenia w terminalu, chyba że podano `--force`. `set`, `delete` oraz `import` akceptują `--dry-run`.

## Zadania {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` wyświetla wskazane zadanie. `create` otwiera interaktywny edytor definicji. `validate` sprawdza formy zadań obsługiwane przez wykonawcę. `delete` wymaga potwierdzenia usunięcia dokładnie wskazanego zadania, z opcją `--force` dla automatyzacji. `create` oraz `delete` akceptują `--dry-run`.

## Wartości domyślne {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Cztery edytory zapisują wartości domyślne celów lub poleceń po pomyślnym zakończeniu całego przepływu monitów. Każdy z nich akceptuje `--dry-run`. Zwykłe pliki mogą pozostawiać wartości domyślne jako niejawne. Użyj `config set` do jawnej zmiany bez nadzoru.

Bieżące źródło wyprowadza edytor wartości domyślnych poleceń na podstawie zarejestrowanych opcji i podpoleceń natywnych poleceń. Nie ogłasza już nieistniejących schematów `exec`, `sync` ani wyłącznie aliasowego `cp`. Nieznane klucze oraz parametry sterujące wyłącznie wywołaniem są odrzucane. Ta zmiana jest nowsza niż opublikowana wersja 0.12.0.

## Walidacja i narzędzie doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` wczytuje konfigurację i zgłasza problemy ze schematem, celami i definicjami zadań. Błędy walidacji powodują zakończenie z kodem błędu. `validate --output json` zwraca jeden dokument z polami `valid`, `errors` oraz `warnings`. `doctor --output json` zawiera swoje zmiany i wynik walidacji w jednym dokumencie.

`doctor` normalizuje wersję konfiguracji i proponuje brakujące metadane projektu. W bieżącym źródle waliduje pełnego proponowanego kandydata przed zapisaniem jakichkolwiek poprawek; nieprawidłowe opcje natywnych poleceń również blokują zapis. `--dry-run` waliduje i wyświetla podgląd tego kandydata bez zapisywania go. `--defaults` dodaje wspólny punkt odniesienia (`version: '1.0'` oraz cel lokalny), a nie drugi wykaz wszystkich wartości domyślnych CLI lub adapterów.

Te poprawki walidacji i wartości domyślnych są nowsze niż wersja npm 0.12.0. W tamtym wydaniu należy przejrzeć proponowane zmiany i uruchomić jawną walidację po edycji. Metadane są opcjonalne, a cel Kubernetes może prawidłowo wybierać pody za pomocą etykiety bez jawnej nazwy poda.

## Zaufanie do konfiguracji {#configuration-trust}

Konfiguracja zawierająca podstawienia poleceń może wykonywać kod podczas wczytywania. Zatwierdzenie jest powiązane z przejrzaną zawartością pliku.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` znajduje najbliższy plik `.xec/config.yaml` lub `.xec/config.yml` bez wczytywania jego poleceń, a następnie prosi o zatwierdzenie. `--list` wyświetla istniejące zatwierdzenia. `--revoke` usuwa zatwierdzenie dla wybranej konfiguracji projektu.

## Powiązane przewodniki {#related-guides}

- [Pliki konfiguracyjne](../../configuration/config-file.md)
- [Walidacja konfiguracji](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Sekrety](./secrets.md)
