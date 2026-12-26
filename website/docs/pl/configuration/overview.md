---
title: "Przegląd konfiguracji"
description: "Wybierz, co powinno trafić do konfiguracji, skryptów i natywnych poleceń projektu"
slug: "/pl/docs/configuration/overview"
locale: "pl"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Przegląd konfiguracji {#configuration-overview}

Używaj `.xec/config.yaml` do nadawania nazw celom wykonania, komponowania powtarzalnych zadań oraz wybierania wartości specyficznych dla środowiska. Rozgałęzioną logikę aplikacji utrzymuj w skryptach TypeScript. Nadaj operacji własne natywne polecenie projektu wtedy, gdy potrzebuje ona walidowanych opcji, generowanej pomocy oraz przejrzystego interfejsu dla operatora.

Konfiguracja opisuje polecenia do wykonania. Nie uzgadnia ona w sposób ciągły stanu infrastruktury, nie odkrywa procedury wycofania zmian ani nie dowodzi, że zdalne wdrożenie zostało ukończone. Przepływ wdrożeniowy musi zdefiniować te operacje i zweryfikować ich rezultaty. Cyklem życia aplikacji zarządzanych przez Omnitron zarządza Omnitron.

## Zacznij od jednego uruchamialnego zadania {#quick-start-example}

Utwórz `.xec/config.yaml` w projekcie z [przypiętym CLI](../introduction/installation.md):

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

Pierwsze dwa zadania są niezależnymi operacjami. `check` składa je w zadanej kolejności; niepowodzenie zatrzymuje sekwencję, chyba że zadanie jawnie deklaruje inną politykę. Komunikat jest danymi procesu, a nie fragmentem tekstu programu powłoki.

## Wybierz właściciela dla każdego obszaru {#key-concepts}

| Obszar | Konfiguracja lub API |
| --- | --- |
| Gdzie wykonuje się polecenie | `targets` oraz `target` w zadaniu |
| Powtarzane polecenie lub uporządkowane kroki | `tasks` |
| Wartości współdzielone przez zadania | `vars` |
| Nazwane nadpisania środowiskowe | `profiles` |
| Dane uwierzytelniające | Zaimplementowany dostawca sekretów i odwołania do sekretów |
| Domyślne ustawienia istniejącego polecenia CLI | `commands.<canonical-name>` |
| Rozgałęzienia, typowane dane, własne odzyskiwanie | `.xec/scripts/*.ts` oraz API Core/Ops |
| Specyficzny dla projektu interfejs operatora | `.xec/commands/*.ts` lub `.js` |

Skrypt uruchamia się lokalnie; jego wywołania `$` wybierają lokalne lub zdalne silniki wykonania. Wczytanie skryptu nie jest równoznaczne z wysłaniem całego jego środowiska uruchomieniowego JavaScript na cel. Xec może wywołać narzędzie Turbo, aby skorzystać z istniejącego grafu zależności pakietów oraz pamięci podręcznej budowania; zadania YAML nie zastępują grafu pakietów Turbo.

## Hierarchia konfiguracji {#configuration-hierarchy}

Menedżer scala poniższe źródła, od najniższego do najwyższego priorytetu:

1. Współdzielona konfiguracja bazowa wbudowana w narzędzie.
2. Globalny plik `~/.xec/config.yaml` lub `$XEC_HOME_DIR/config.yaml`.
3. Wykryty plik projektu lub plik wybrany jawnie przez obsługiwaną opcję `--config`.
4. Dodatkowy plik wskazany przez `XEC_CONFIG`.
5. Środowiskowe nadpisania ścieżkowe `XEC_*`.
6. Wybrany profil wraz z jego odziedziczonymi wartościami.

Obiekty są scalane rekurencyjnie; tablice są zastępowane. Parametry zadań są przekazywane na potrzeby pojedynczego wywołania i mają własną przestrzeń nazw `${params.name}`. Nie stanowią one siódmej warstwy konfiguracji.

Każde podkreślenie w nadpisaniu środowiskowym rozdziela segment ścieżki: `XEC_VARS_APP_NAME=service` ustawia `vars.app.name`, a nie `vars.app_name`. Wartości z tego źródła są łańcuchami znaków. Profil ma wyższy priorytet niż ta warstwa środowiskowa, więc może ponownie nadpisać tę wartość.

## Organizacja projektu {#file-structure}

:::filetree{title="Automatyzacja projektu"}
- `.xec/`
  - `config.yaml` — Cele, zadania i wartości wielokrotnego użytku
  - `profiles/`
    - `staging.yaml` — Opcjonalny osobny profil
  - `scripts/`
    - `check.ts` — Typowana orkiestracja
  - `commands/`
    - `deploy.ts` — Rejestracja i implementacja natywnego polecenia
- `package.json` — Przypięta zależność Xec oraz znane aliasy zadań
- `pnpm-lock.yaml` — Dokładne rozwiązanie zależności
:::

Zatwierdź konfigurację i plik lockfile w repozytorium. Dane uwierzytelniające przechowuj u dostawcy sekretów lub w środowisku procesu, a nie w przykładach, argumentach zadań czy kontroli wersji.

## Walidacja przed wykonaniem {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

Walidacja wykrywa błędy konfiguracji i definicji zadań. Nie łączy się z każdym zadeklarowanym hostem, nie weryfikuje zdalnych uprawnień ani nie wykonuje każdego skryptu. Pomyślna kontrola schematu jest dowodem przygotowania, a nie potwierdzeniem wdrożenia.

`${cmd:...}` uruchamia kod podczas ładowania konfiguracji i dlatego wymaga zaufania do dokładnie przejrzanego pliku. Wybieraj dosłowną konfigurację oraz jawne zadanie wtedy, gdy obserwacja może trwać długo, zakończyć się niepowodzeniem lub wywołać efekt uboczny.

:::note Zakres wersji
Te przewodniki opisują Xec 0.13.0. Domyślne ustawienia poleceń korzystają z zarejestrowanego schematu CLI, `doctor` waliduje proponowane zmiany, a szkieletowanie (scaffolding) generuje obsługiwane zadania i profile. Zobacz [walidację konfiguracji](./advanced/validation.md), aby poznać pozostałe ograniczenie loadera oraz jawną kontrolę ścisłą.
:::

## Zobacz także {#see-also}

- [Referencja pliku konfiguracyjnego](./config-file.md)
- [Cele](./targets/overview.md)
- [Zadania](./tasks/simple-tasks.md)
- [Profile](./profiles/overview.md)
- [Natywne polecenia projektu](../commands/custom/creating-commands.md)
