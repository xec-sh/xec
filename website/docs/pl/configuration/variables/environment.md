---
title: "Zmienne środowiskowe"
description: "Dane wejściowe konfiguracji, środowiska procesów potomnych oraz sekrety bez niejawnych uprawnień"
slug: "/pl/docs/configuration/variables/environment"
locale: "pl"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Zmienne środowiskowe {#environment-variables}

Używaj zmiennych środowiskowych dla wartości dostarczanych przez stację roboczą, runner CI lub menedżera usług. Definicje operacji, wybór celów oraz walidację utrzymuj w zweryfikowanej konfiguracji projektu. Sama wartość nie stanowi uprawnienia do wykonania polecenia.

Trzy środowiska pozostają od siebie odrębne: proces uruchamiający Xec, konfiguracja rozwiązana przez Xec oraz proces potomny lub cel zdalny. Ustawienie zmiennej konfiguracyjnej nie powoduje jej automatycznego eksportu do procesu potomnego ani na host zdalny.

:::note Zakres wersji
Dosłowne traktowanie danych wejściowych w czasie wykonania, bezpieczna interpolacja w zadaniach, podglądy bez wykonywania poleceń oraz `envMode: 'replace'` opisują implementację wersji 0.13.0.
Nie zakładaj istnienia tych gwarancji w opublikowanym Xec 0.12.0. W tamtym wydaniu nie dopuszczaj niezaufanych wartości do wykonywalnej konfiguracji; zaktualizuj narzędzie przed oparciem się na tych granicach izolacji. Przykłady odczytujące wyłącznie zwykłe wartości środowiskowe nie wymagają trybu zastępowania.
:::

## Typy zmiennych środowiskowych {#environment-variable-types}

### Ustawienia Xec {#1-xec-system-variables}

| Zmienna | Przeznaczenie |
| --- | --- |
| `XEC_CONFIG` | Dodatkowy plik konfiguracyjny, scalany z konfiguracją projektu z wyższym priorytetem |
| `XEC_PROFILE` | Profil wybierany, gdy wywołujący nie wskazał żadnego jawnie |
| `XEC_HOME_DIR` | Globalny katalog konfiguracji; domyślnie `~/.xec` |
| `XEC_COMMANDS_PATH` | Dodatkowe katalogi z poleceniami projektu |
| `XEC_DEBUG` | Włącza wyjście diagnostyczne; usuń tę zmienną w normalnym trybie pracy |
| `NO_COLOR` | Wymusza wyjście terminala bez kolorowania |

Ścieżki poleceń w wersji rozwojowej używają separatora list ścieżek właściwego dla platformy: `:` w systemach POSIX oraz `;` w systemie Windows. Xec 0.12.0 dzieli to ustawienie wyłącznie znakiem `:`, co nie sprawdza się przy ścieżkach z literą dysku w Windows. Katalogi poleceń zawierają kod wykonywalny — dodawaj wyłącznie zaufane katalogi. Zmienna `XEC_NO_INTERACTIVE` jest używana podczas inicjalizacji szkieletu projektu (scaffolding); **nie** stanowi ona uniwersalnej gwarancji, że każde polecenie pominie interaktywne pytania. Używaj jawnych opcji nieinteraktywnych poszczególnych poleceń oraz udokumentowanego zachowania dla CI.

### Zmienne konfiguracyjne {#2-configuration-variables}

Używaj `XEC_VARS_` dla danych konfiguracyjnych. Każdy znak podkreślenia staje się separatorem ścieżki, a wartości pozostają ciągami znaków:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Nadpisuje to `vars.database.host`, a nie `vars.database_host`. Dla klucza zawierającego podkreślenie zadeklaruj ten klucz w pliku YAML i odwołaj się do zwykłej zmiennej środowiskowej za pomocą `${env.NAME}`. Nie używaj dowolnych nazw z prefiksem `XEC_` na potrzeby ustawień aplikacji. Moduł ładujący mapuje nazwy z prefiksami na ścieżki konfiguracyjne; nieobsługiwane ścieżki mogą zakończyć się błędem walidacji. Wersja rozwojowa odrzuca próby definiowania sekcji `tasks` lub `profiles` za pomocą nadpisań środowiskowych.

### Sekrety {#3-secret-variables}

Dostawca sekretów `env` domyślnie odczytuje zmienne z prefiksem `SECRET_`. Przykładowo `${secrets.api-key}` odczytuje zmienną `SECRET_API_KEY`: klucz jest zamieniany na wielkie litery, a kropki i łączniki stają się podkreśleniami. Dostarczaj wartość przez środowisko procesu Xec, a nie przez plik w repozytorium lub argument wiersza poleceń. Zobacz [zarządzanie sekretami](#secret-management).

### Zmienne aplikacji {#4-user-environment-variables}

Nazwy takie jak `APP_API_URL`, `NODE_ENV` czy `PATH` należą do aplikacji lub hosta. Xec odczytuje je poprzez `${env.NAME}` w konfiguracji lub `process.env.NAME` w skrypcie lokalnym. Stosuj prefiks aplikacji zamiast zarezerwowanego prefiksu `XEC_`. Zachowuj zmienne hosta takie jak `HOME` i `PATH`, chyba że dana operacja jawnie wymaga innej wartości.

## Korzystanie ze zmiennych środowiskowych {#using-environment-variables}

### Wartości konfiguracyjne {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Nieustawiona wartość bez podanej wartości domyślnej powoduje błąd. Pusty ciąg znaków jest dostarczoną wartością i nie aktywuje wartości domyślnej. Interpolator w wersji rozwojowej akceptuje zarówno `${env.NAME:default}`, jak i `${env.NAME:-default}` z tą samą semantyką **tylko gdy nieustawiona** (unset-only); nie jest to operator `:-` powłoki reagujący również na pusty ciąg znaków.

Wartości środowiskowe, parametry zadań, wyniki sekretów oraz wyjście poleceń pozostają w wersji rozwojowej traktowane dosłownie, nawet jeśli ich tekst zawiera `${cmd:...}`. Zweryfikowane szablony konfiguracji mogą odwoływać się do innych zmiennych; dane z czasu wykonania nie mogą rekurencyjnie przekształcić się w wykonywalny tekst szablonu. Nie czyni to jednak pliku konfiguracyjnego piaskownicą: zapisane przez autora wyrażenia `${cmd:...}` stanowią kod wykonywalny i wymagają [zaufania konfiguracji](../../commands/built-in/config.md).

### Zadania poleceń {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Uruchom `pnpm exec xec run show-mode`. Sekcja `env` zadania dostarcza wartości procesowi potomnego; nie zastępuje ona lokalnego dziedziczonego środowiska. W zadaniu wieloetapowym wartości etapu nadpisują wartości zadania, a jawne opcje wykonania nadpisują oba te poziomy. Domyślne wartości celu są stosowane przed wartościami zadania i wykonania. Cel zdalny otrzymuje zadeklarowane dla niego wartości; nie zakładaj, że całe lokalne środowisko jest przekazywane dalej.

W przypadku interpolowanych argumentów poleceń pozwól, aby to Xec zarządzał eskejpowaniem. W wersji rozwojowej `${params.name}` jest traktowane jako dane, również wewnątrz zwykłych słów ujętych w cudzysłów w POSIX/PowerShell. Odwołania po znakach ucieczki powłoki, w komentarzach lub w niejednoznacznych zagnieżdżonych programach powłoki są odrzucane; tablice argumentów nie mogą występować wewnątrz cudzysłowów. Gdy to możliwe, preferuj interpolację bez cudzysłowów oraz jawne argv. Nie buduj tekstu polecenia powłoki z niezaufanych ciągów znaków.

### Skrypty {#in-scripts}

Pole `script` zadania jest ścieżką do pliku, a nie kodem JavaScript wpisanym bezpośrednio. Ten skrypt sprawdza obecność zmiennych bez wypisywania poświadczeń:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Uruchom `pnpm exec xec run ./verify-environment.ts`. Skrypty wykonują się lokalnie w procesie Xec. Domyślne zmienne środowiskowe zadania/celu dotyczą ich silnika poleceń `$target`; nie modyfikują `process.env`, nie przenoszą skryptu na maszynę zdalną ani nie izolują jego importów. Dla oddzielnie zarządzanego procesu potomnego użyj zadania polecenia.

## Kolejność pierwszeństwa zmiennych środowiskowych {#environment-variable-precedence}

Źródła konfiguracji są scalane od najniższego do najwyższego priorytetu:

1. Wbudowane wartości domyślne.
2. Konfiguracja globalna w `XEC_HOME_DIR` (zazwyczaj `~/.xec`).
3. Konfiguracja projektu.
4. Plik wskazany przez `XEC_CONFIG`.
5. Nadpisania środowiskowe z prefiksami, takie jak `XEC_VARS_PORT`.
6. Nadpisania zmiennych i celów z aktywnego profilu.

Wartości profilu mogą więc nadpisać zmienną `XEC_VARS_PORT`. Jest to kolejność pierwszeństwa konfiguracji, odrębna od scalania środowiska procesu potomnego. Dla wartości niebędącej sekretem możesz sprawdzić wynik za pomocą `pnpm exec xec config get vars.port`; nie zrzucaj rozwiązanej konfiguracji zawierającej poświadczenia do logów CI.

## Ustawianie zmiennych środowiskowych {#setting-environment-variables}

### Bieżące wywołanie lub powłoka {#shell-export}

W powłokach POSIX poprzedź zmiennymi pojedyncze wywołanie:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

W PowerShell ustaw zmienną środowiskową procesu przed wywołaniem tego samego polecenia:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Powyższe przykłady zakładają istnienie zadania `show-mode` z wcześniejszej sekcji. Nie tworzą one trwałego ustawienia na hoście ani nie wdrażają aplikacji.

### Pliki `.env` {#env-files}

Xec nie ładuje automatycznie plików `.env`, a `dotenv` nie jest zaimplementowanym dostawcą sekretów. Przed uruchomieniem Xec użyj wstrzykiwania środowiska oferowanego przez system CI/menedżer usług albo jawnego, zaufanego modułu ładującego pliki środowiskowe. Polecenie powłoki `source` wykonuje plik jako kod — nie jest bezpiecznym parserem dotenv. Unikaj konstrukcji `export $(cat .env | xargs)`, która gubi cudzysłowy i może ujawnić wartości. Prawdziwe pliki `.env` trzymaj poza kontrolą wersji; plik `.env.example` powinien zawierać wyłącznie nazwy oraz nieszkodliwe wartości domyślne.

### Zadania CI {#cicd-systems}

Dostarczaj sekrety za pomocą chronionego środowiska systemu CI, ograniczonego zakresem do kroku, który ich potrzebuje. Zainstaluj przypięte zależności projektu przed wywołaniem `pnpm exec xec run <task>`. Zweryfikuj, które rewizje przepływów pracy oraz niezaufane kontrybucje mają dostęp do tych wartości. Xec nie konfiguruje uprawnień CI, nie aprowizuje sekretów ani nie sprawia, że powtórne wdrożenie jest bezpieczne tylko dlatego, że stanowi zadanie.

### GitHub Actions {#github-actions}

Ustawiaj dane wejściowe niebędące sekretami w mapie `env` zadania lub kroku, a poświadczenia wstrzykuj z magazynu sekretów repozytorium lub środowiska. Ograniczaj środowiska wdrożeniowe i uprawnienia niezależnie od Xec. Wymagane są pobranie kodu (checkout), instalacja zależności oraz jawny krok `run`; sam blok `env` nie tworzy przepływu pracy.

### GitLab CI {#gitlab-ci}

Używaj chronionych zmiennych CI przypisanych do docelowego środowiska i zadania. Maskowanie logów nie powstrzymuje zadania przed odczytaniem własnego środowiska; sprawdź kod zadania i poziom zaufania runnera przed przekazaniem poświadczeń.

### Jenkins {#jenkins}

Wiąż poświadczenia wewnątrz odpowiedniego etapu potoku (pipeline). Wywołuj tam to samo przypięte polecenie projektu Xec; nie umieszczaj wartości poświadczeń bezpośrednio w ciągach poleceń powłoki ani nie zapisuj ich w generowanej konfiguracji projektu.

## Wybór profilu przez środowisko {#profile-selection-via-environment}

### Domyślny profil sesji {#default-profile}

Zmienna `XEC_PROFILE` wybiera zadeklarowany profil dla poleceń ładujących konfigurację projektu. Nie wpływa ona na niezależny skrypt wyłącznie przez sam fakt ustawienia. Używaj jawnego środowiska lub zweryfikowanego zadania CI zamiast zgadywać profil produkcyjny na podstawie nazwy użytkownika, nazwy gałęzi lub obecności zmiennej `CI`.

### Pojedyncze wywołanie {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Zakłada to istnienie profilu `staging`. Jawny profil przekazany przez wywołującego API ma pierwszeństwo przed zmienną `XEC_PROFILE`. Zobacz [profile](../profiles/overview.md), aby poznać sposób deklarowania i dziedziczenia.

### Jawny wybór w automatyzacji {#dynamic-profile-selection}

Zadanie CI może wybrać zweryfikowany profil na podstawie zadeklarowanego parametru środowiskowego. Zwaliduj ten wybór przed wywołaniem Xec i odrzuć nieznane wartości; nie stosuj środowiska produkcyjnego jako wartości zapasowej dla nierozpoznanej gałęzi lub użytkownika.

## Zarządzanie sekretami {#secret-management}

### Dostawca środowiskowy {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Dostarcz zmienną `SECRET_API_KEY` przed załadowaniem tej konfiguracji. Pusta wartość od dostawcy jest traktowana jako brakująca; nie używaj pustego sekretu jako wartości znacznikowej. Zaimplementowani dostawcy to `local`, `env` oraz `git`; Vault, AWS Secrets Manager, 1Password i dotenv nie są zaimplementowani. Wyszukiwanie sekretów posiada także mechanizm zapasowy dla środowiska `SECRET_`; niestandardowy prefiks dostawcy nie stanowi granicy izolacji.

Zapisy dokonywane przez dostawcę w `env` zmieniają wyłącznie bieżący proces. Nie utrzymują się między kolejnymi wywołaniami ani nie aktualizują magazynu sekretów CI. Nie umieszczaj sekretów w `vars`, chyba że odbiorca potrzebuje rozwiązanej wartości, i nigdy nie wypisuj całego wyniku.

## Debugowanie zmiennych środowiskowych {#debugging-environment-variables}

### Śledzenie danych wejściowych niebędących sekretami {#trace-variable-resolution}

Śledź nazwaną wartość wejściową przez środowisko hosta, odwołanie w konfiguracji oraz przypisanie `env` procesu potomnego. Sprawdzaj obecność na każdej granicy zamiast wypisywać wszystkie zmienne środowiskowe lub wartości konfiguracyjne. [Lista kolejności pierwszeństwa](#environment-variable-precedence) wyjaśnia, który zdefiniowany profil może ją nadpisać.

### Testowanie nadpisania {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Użyj nieszkodliwej wartości oraz docelowego profilu projektu. Weryfikuje to rozwiązywanie konfiguracji, a nie to, czy aplikacja akceptuje dany port ani czy otrzymał go zdalny proces.

## Typowe wzorce {#common-patterns}

### Środowisko deweloperskie {#development-environment}

Lokalne adresy API i tryby działania przechowuj w profilu deweloperskim lub w domyślnych wartościach niebędących sekretami. Jawnie wymagaj poświadczeń. Unikaj ogólnego `DEBUG=*` w przykładach, które mogą zostać skopiowane do współdzielonych środowisk.

### Środowisko produkcyjne {#production-environment}

Pozwól menedżerowi usług lub chronionemu środowisku CI dostarczać sekrety w czasie wykonania. Jawnie wybieraj cel wdrożenia oraz profil. Nie zapisuj rozwiązanej konfiguracji zawierającej poświadczenia jako wielokrotnie używanego artefaktu wydania.

### Docker {#docker-environment}

Deklaruj środowisko kontenera przez cel Docker lub jego nadrzędną konfigurację wdrożeniową. Nie wbudowuj sekretów w instrukcje `ENV` pliku Dockerfile ani w warstwy obrazu. Lokalne `process.env` nie jest środowiskiem kontenera.

### Kubernetes {#kubernetes-environment}

Używaj zweryfikowanych odwołań do środowiska/obiektów Secret danego obciążenia oraz kontroli dostępu Kubernetes. Przekazanie wartości do polecenia `kubectl exec` nie aktualizuje obiektu Deployment ani nie rotuje jego podów. Xec nie wykonuje takich operacji cyklu życia w sposób niejawny.

## Najlepsze praktyki bezpieczeństwa {#security-best-practices}

### Trzymaj poświadczenia poza kodem źródłowym {#1-never-commit-secrets}

Trzymaj poświadczenia, prawdziwe pliki środowiskowe i rozwiązaną konfigurację poza systemem Git. Dodanie pliku do ignorowanych po jego zatwierdzeniu nie usuwa go z historii — zrotuj ujawnione poświadczenia u ich właściciela. Używaj [dostawców sekretów](#secret-management), aby dostarczać dane bez osadzania ich w tekście poleceń.

### Wybierz właściciela sekretów {#2-use-secret-management}

Korzystaj z dostawcy będącego właścicielem poświadczenia, z dostępem ograniczonym do zakresu danej operacji. Zmienna środowiskowa jest mechanizmem transportowym wartości, a nie zaszyfrowanym magazynem czy trwałym systemem zarządzania sekretami.

### Waliduj przed wprowadzeniem zmian {#3-validate-required-variables}

Sprawdzaj wymagane nazwy, formaty wartości oraz wybrany cel przed rozpoczęciem mutacji. Zależność zadania lub jawne sprawdzenie w skrypcie może przejąć tę walidację; nie istnieje kontrakt zadań `hooks.before`. Tryb próbny (dry-run) jest podglądem, a nie przyzwoleniem na pominięcie walidacji ani dowodem, że wdrożenie się powiedzie.

### Ograniczaj dane wyjściowe {#4-sanitize-output}

Raportuj nazwy brakujących zmiennych, a nie ich wartości. Redakcja danych diagnostycznych jest jedynie ostatnią linią obrony, a nie gwarancją rozpoznania każdego sekretu specyficznego dla aplikacji. Surowe strumienie stdout/stderr API są celowo dostępne dla wywołującego — oczyszczaj wszystko, co publikujesz w logach lub raportach.

### Ograniczaj dane wejściowe procesu potomnego {#5-use-minimal-exposure}

Mapa `env` domyślnie **scala się** z dziedziczonymi zmiennymi lokalnymi. Nie jest to lista dozwolonych (allowlist). Wersja rozwojowa Core wspiera jawne lokalne `envMode: 'replace'`, przekazywane również przez Pipeline oraz operacje wydania. Tryb ten przekazuje wyłącznie dostarczoną mapę, w tym jawne `PATH`, gdy jest wymagane; pominięcie mapy oznacza puste środowisko. Zdalne adaptery odrzucają tryb zastępowania przed wykonaniem. Zobacz [środowiska Pipeline](../../ops/pipeline.md) oraz [dane wejściowe wydania](../../ops/release.md).

Tryb zastępowania ogranicza dane wejściowe procesu; nie tworzy piaskownicy dla systemu plików, sieci ani dostępu do jądra systemu. Sekcja `env` zadania w YAML nie włącza tego trybu. Wybierz odpowiednie API wykonania oraz tożsamość procesu/kontenera o najmniejszych uprawnieniach odpowiednich dla operacji.

## Rozwiązywanie problemów {#troubleshooting}

### Brakujące wartości {#variable-not-found}

Sprawdź obecność zmiennej bez ujawniania jej wartości:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Jeśli ładowanie konfiguracji kończy się niepowodzeniem, upewnij się, że zmienna jest wyeksportowana do procesu Xec i zgadza się wielkość liter. Wartość znajdująca się w pliku startowym powłoki nadrzędnej lub w usłudze zdalnej nie jest automatycznie dostępna lokalnie. Sprawdzaj wyłącznie znane klucze konfiguracyjne niebędące sekretami.

### Nieoczekiwana kolejność pierwszeństwa {#variable-not-overriding}

Sprawdź aktywny profil oraz opisaną wyżej kolejność źródeł konfiguracji. `XEC_VARS_APP_NAME` oznacza `vars.app.name`, a nie `vars.app_name`. Nadpisania środowiskowe są ciągami znaków; waliduj i konwertuj wejściowe dane liczbowe lub logiczne aplikacji na ich docelowej granicy. Po diagnozie usuń zmienną `XEC_DEBUG` i przejrzyj każdy log debugowania przed jego udostępnieniem.

### Znaki specjalne {#special-characters}

Cytuj wartości zgodnie z zasadami powłoki hosta przed uruchomieniem Xec. Przykładowo pojedyncze cudzysłowy POSIX zachowują dosłownie znaki `$`, odwrotne apostrofy oraz spacje:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Interpolacja Xec oraz parsowanie powłoki to dwa różne etapy. Unikaj ponownego parsowania danych z czasu wykonania przez powłokę; używaj argumentów szablonu lub jawnego argv przez Core.

## Uwagi specyficzne dla platformy {#platform-specific-notes}

### Linux i macOS {#linuxmacos}

Polecenia eksportu wpływają na bieżącą powłokę i jej procesy potomne. Menedżer usług może używać innego środowiska niż powłoka interaktywna. Nie zakładaj, że edycja pliku startowego powłoki zaktualizuje już działającą usługę.

### Windows {#windows}

Polecenia `$env:NAME` w PowerShell oraz `set NAME=value` w CMD wpływają na bieżące drzewo procesów. Trwałe ustawienia użytkownika lub maszyny dotyczą przyszłych procesów, a nie działającej instancji Xec. W wersji rozwojowej CLI używaj znaku `;` do oddzielania katalogów poleceń.

### WSL {#wsl}

Procesy Windows i WSL stosują odmienne konwencje środowisk oraz ścieżek. Przekazuj wyłącznie nazwane wartości, których potrzebujesz; nie udostępniaj całego środowiska zawierającego sekrety i nie mieszaj ścieżek poleceń Windows ze ścieżkami Linux.

## Łatwa w utrzymaniu konfiguracja {#best-practices}

### Dokumentuj wymagane nazwy {#1-document-required-variables}

Dla każdej danej wejściowej udokumentuj jej właściciela, oczekiwany format, czy jest wymagana oraz czy może pojawiać się w logach. Lista w pliku README jest dokumentacją, a nie wykonywalną walidacją — sprawdzenie musi wykonać zadanie lub aplikacja.

### Dostarczaj nieszkodliwe przykłady {#2-provide-example-configuration}

Plik `.env.example` może wymieniać lokalne wartości domyślne niebędące sekretami oraz puste placeholdery dla wymaganych poświadczeń. Wyjaśnij, w jaki sposób wybrane środowisko uruchomieniowe go ładuje; Xec nie ładuje plików niejawnie tylko ze względu na ich nazwę.

### Utrzymuj przejrzyste przestrzenie nazw {#4-use-consistent-naming}

Zarezerwuj prefiks `XEC_` dla ustawień i nadpisań Xec. Używaj spójnego prefiksu aplikacji dla zwykłych wartości oraz skonfigurowanego prefiksu dostawcy sekretów dla poświadczeń.

### Celowo grupuj konfigurację {#5-group-related-variables}

Używaj zagnieżdżonych obiektów `vars` dla powiązanych ustawień i waliduj je wspólnie. Pamiętaj, że `XEC_VARS_DATABASE_HOST` adresuje ścieżkę zagnieżdżoną; w tej składni nadpisania znaki podkreślenia pełnią rolę separatorów, a nie dosłownych znaków.

## Zobacz także {#see-also}

- [Zmienne](./overview.md): odwołania i interpolacja.
- [Profile](../profiles/overview.md): zweryfikowana konfiguracja specyficzna dla środowiska.
- [Polecenia konfiguracji](../../commands/built-in/config.md): inspekcja i zaufanie.
- [Zadania](../tasks/overview.md): wykonywalne operacje i zależności.
