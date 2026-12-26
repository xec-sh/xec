---
sidebar_position: 2
title: "Budowanie potoków CI/CD"
description: "Uruchamiaj jedno zadanie Xec lokalnie i w CI, przetestuj jego ścieżkę błędów i przekaż zaakceptowany artefakt do wdrożenia."
slug: "/pl/docs/guides/automation/ci-cd-pipelines"
locale: "pl"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Budowanie potoków CI/CD {#building-cicd-pipelines}

Udostępnij współtwórcom i runnerowi CI to samo polecenie: `pnpm exec xec run ci`.
Zacznij od uporządkowanego zadania. Dodaj polecenie projektu, gdy potrzebujesz
typowanego interfejsu, grafu zależności lub raportu czytelnego maszynowo.

## Dlaczego Xec w CI/CD? {#why-xec-for-cicd}

Recenzent powinien móc odtworzyć nieudane zadanie z tego samego commita i pliku
blokady (lockfile). Repozytorium definiuje, co sprawdzać. Dostawca CI zapewnia
runner, zdarzenie, uprawnienia oraz magazyn artefaktów. System budowania
pakietów, taki jak Turbo, nadal może zarządzać kolejnością i pamięcią podręczną
w przestrzeni roboczej.

## Podstawowa struktura potoku {#basic-pipeline-structure}

### Prosty potok budowania {#simple-build-pipeline}

Użyj projektu Node z plikami `src/index.mjs` oraz `test/unit.test.mjs`. Jeśli
właśnie ukończyłeś [sprawdzanie katalogu](./first-automation.md), możesz
zachować jego zadanie `check` i użyć `task: check` zamiast kroku testów
jednostkowych poniżej. W przykładzie w podanej formie wymagane są oba pliki.
Postępuj zgodnie z
[instalacją w projekcie](../../introduction/installation.md#project-installation),
aby przypiąć opublikowane CLI i zatwierdzić plik blokady. Scal poniższe zadania
do `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Uruchom z katalogu głównego repozytorium. Na świeżej kopii roboczej najpierw
zainstaluj zablokowane zależności.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Podgląd opisuje skonfigurowane kroki bez uruchamiania testów. Aby sprawdzić
obsługę błędów w jednorazowej kopii, wprowadź błąd składniowy w `src/index.mjs`.
Polecenie musi zakończyć się niepowodzeniem przed uruchomieniem testów. Napraw
błąd i uruchom ponownie. Aby odizolować zawodzący zestaw testów, użyj
`pnpm exec xec run ci:unit`.

### Potok z etapami {#pipeline-with-stages}

Kroki wykonują się po kolei i domyślnie zatrzymują na nieobsłużonym błędzie.
Nadaj każdemu zadaniu podrzędnemu limit czasu (timeout), jeśli jego plik
wykonywalny wymaga konkretnego terminu. Ustaw osobny budżet dla całego zadania
CI. Jeśli projekt ma już polecenie budowania, wywołaj je raz w zadaniu po
sprawdzeniach. W przypadku przestrzeni roboczej z grafem budowania pozwól jej
narzędziu do budowania rozwiązać wymagania wstępne.

Użyj [zadań wielokrokowych](../../configuration/tasks/multi-step-tasks.md) dla
uporządkowanych sprawdzeń lub niezależnych grup. Do wyrażania zależności między
konkretnymi krokami użyj `Pipeline` z `@xec-sh/ops/pipeline` wewnątrz polecenia
projektu. [Przykład testowania](./testing.md#test-suite-manager) pokazuje, jak
przetestować błąd zależności bez runnera CI.

## Integracja z GitHub Actions {#github-actions-integration}

### Akcja GitHub napędzana przez Xec {#xec-powered-github-action}

[Przepis dla GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow)
pobiera kod źródłowy, przygotowuje zestaw narzędzi (toolchain), instaluje
zależności z zamrożonego pliku blokady i uruchamia `ci`. Zmiana w zestawie
testów należy do definicji zadania.

### Skrypt potoku CI {#ci-pipeline-script}

Jako przykład z opcjami, repozytorium Xec rejestruje polecenie `verify` w pliku
`.xec/commands/verify.ts`. W kopii roboczej Xec z zainstalowanymi zależnościami
sprawdź oba plany.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

Plan lokalny sprawdza typy projektu oraz wykonuje polecenie weryfikacji i
przykłady wprowadzające. Plan CI dodaje budowanie pakietów i fikstury wydania.
Uruchom dowolny z planów, usuwając `--dry-run`. Oba polecenia zatrzymują się w
razie błędu. `pnpm exec xec verify --audit` to osobne sprawdzenie online w bazie
OSV. Podejrzyj je z `--audit --dry-run` przed użyciem w zadaniu o ograniczonym
dostępie. Te opcje należą do polecenia tego repozytorium. Definiuj własne
polecenia w [`.xec/commands`](../../commands/custom/creating-commands.md).

## Wdrożenia wielośrodowiskowe {#multi-environment-deployments}

### Potok wdrożeń progresywnych {#progressive-deployment-pipeline}

1. Zbuduj kandydata raz. Zapisz commit źródłowy, toolchain oraz skrót (digest) artefaktu.
2. Przetestuj rzeczywisty artefakt. Zachowaj wyniki wraz z jego skrótem.
3. Wymagaj zatwierdzenia dla docelowego środowiska oraz poprzedniej rewizji.
   Zweryfikuj skrót po transferze i przed aktywacją.
4. Sprawdź serwowaną rewizję i stan zdrowia na pierwszym celu przed
   dopuszczeniem pozostałych.
   [Przećwicz nieudane wdrożenie kanarkowe lokalnie](./deployment.md#simple-file-based-deployment).

## CI/CD oparte na Dockerze {#docker-based-cicd}

### Budowanie i testowanie w kontenerach {#building-and-testing-in-containers}

Używaj zweryfikowanego obrazu budowania i przestrzeni roboczej izolowanej dla
każdego zadania. Uruchamiaj to samo zadanie wewnątrz obrazu. Rozdzielaj
zależności natywne według systemu operacyjnego, architektury i wersji
środowiska uruchomieniowego. Test dymny (smoke test) docelowego obrazu powinien
uruchomić jego prawdziwy punkt wejścia i zweryfikować gotowość, zanim zadanie
zapisze skrót obrazu.

### Potok wdrożeniowy Kubernetes {#kubernetes-deployment-pipeline}

Przekaż chronionemu zadaniu wdrożeniowemu zaakceptowany skrót obrazu oraz dokładny
klaster, przestrzeń nazw i obciążenie (workload). Pozwól kontrolerowi klastra
przeprowadzić wdrożenie. Obserwuj żądaną generację oraz gotowe repliki przed
oznaczeniem zadania jako zakończonego powodzeniem. Trzymaj poświadczenia
wdrożeniowe z dala od zadań dla pull requestów.

## Zaawansowane funkcje potoku {#advanced-pipeline-features}

### Wykonanie warunkowe {#conditional-execution}

W `Pipeline` warunek `condition` dający fałsz tworzy pomyślnie pominięty krok.
Kolejne kroki nadal mogą się uruchomić. Niepowodzenie wymagania wstępnego
zwykle pomija kroki zależne z `success: false`. Gdy zatwierdzenie jest
obowiązkowe, wymagaj pozytywnego dowodu przed akcją wdrożenia. Pominięte
sprawdzenie nie może go dostarczyć.

### Testy macierzowe {#matrix-testing}

Użyj macierzy dostawcy CI, aby zapewnić różne wersje Node lub systemy
operacyjne. Użyj `matrix` w `Pipeline` dla kombinacji wejść, które mogą
współdzielić jeden runner. Warianty wykonują się sekwencyjnie w ramach swojej
grupy kroków. Opcja `concurrency` ogranicza liczbę jednoczesnych grup.

### Monitorowanie potoku {#pipeline-monitoring}

`Pipeline.run` akceptuje obserwatora `onEvent` dla zdarzeń `step-start`,
`step-output` oraz `step-complete`. Nie zapisuj wrażliwych danych wyjściowych w
logach. Błąd obserwatora może odrzucić uruchomienie. W zwróconych wynikach
sprawdź `success`, `status` oraz poszczególne kroki przed zaakceptowaniem
artefaktu.

## Integracja z platformami CI/CD {#integration-with-cicd-platforms}

### Integracja z GitLab CI {#gitlab-ci-integration}

W zadaniu z dostępnymi przypiętymi wersjami Node i pnpm użyj zamrożonej
instalacji oraz `pnpm exec xec run ci` jako dwóch poleceń zadania. Przechowuj
tymczasowe raporty w katalogu artefaktów zadania i ograniczaj chronione zmienne
wyłącznie do etapu wdrożenia.

### Potok Jenkins {#jenkins-pipeline}

Użyj tych samych poleceń w czystej przestrzeni roboczej agenta. Pozwól krokowi
powłoki propagować kod wyjścia. Jeśli zadanie przechwytuje numeryczny status,
jawnie zakończ etap błędem dla wartości niezerowej. Zbieraj raporty w fazie
finalizacji zadania.

## Dobre praktyki {#best-practices}

### 1. Potok jako kod {#1-pipeline-as-code}

Przeglądaj zadanie, polecenia projektu i plik blokady razem. Umieść najkrótsze
polecenie odtwarzające błąd w danych wyjściowych nieudanego zadania.

### 2. Konfiguracja środowiska {#2-environment-configuration}

Deklaruj wersje środowisk uruchomieniowych i wymagania usługowe. Rezerwuj
osobne porty, katalogi tymczasowe i nazwy baz danych dla współbieżnych
uruchomień.

### 3. Zarządzanie sekretami {#3-secrets-management}

Dla publicznych zależności używaj odczytów anonimowych. Tożsamość publikującą
przekazuj wyłącznie do chronionej operacji wysyłania. Traktuj kod z pull
requestu jako niezaufany.

### 4. Zarządzanie artefaktami {#4-artifact-management}

Zachowuj zaakceptowane bajty i zapisy ich weryfikacji pomiędzy ponownymi
próbami. W przypadku wydań pakietów użyj
[API wydań Ops](../../ops/release.md), aby przygotować, opublikować i uzgodnić
tę samą partię. Samo trafienie pamięci podręcznej nie dowodzi akceptacji.

## Rozwiązywanie problemów {#troubleshooting}

### Częste problemy {#common-issues}

| Objaw | Co sprawdzić najpierw |
| --- | --- |
| Brak zadania | Potwierdź katalog główny repozytorium i nazwę zadania w `.xec/config.yaml`. |
| Podgląd przeszedł, ale wykonanie zawiodło | Sprawdź pierwsze rzeczywiste polecenie, zainstalowane narzędzia i fikstury testowe. |
| Wymagane sprawdzenie zostało pominięte | Zbadaj wynik zależności, warunki i status anulowania. |
| Przekroczono limit czasu aktywacji | Odczytaj pierwotną operację i serwowaną rewizję przed rozważeniem ponownej próby. |

## Następne kroki {#next-steps}

- [Projektowanie przepływu pracy projektu](./workflow-design.md)
- [Automatyzacja testów](./testing.md)
- [API Pipeline](../../ops/pipeline.md)

## Podsumowanie {#summary}

To samo polecenie z repozytorium powinno lokalnie odtwarzać błąd CI. Wdrożenie
pobiera zweryfikowany wynik tego polecenia i rejestruje, co trafiło na każdy cel.
