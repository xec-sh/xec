---
title: "Zweryfikowane wydania pakietów"
description: "Zadeklaruj politykę wydań raz. Przygotuj zaplombowane archiwa, potwierdź bajty w rejestrze i uzgodnij wydanie GitHub z tego samego tagu Git."
slug: "/pl/docs/ops/release"
locale: "pl"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Zweryfikowane wydania pakietów {#verified-package-releases}

Przestrzeń robocza ma jedno polecenie wydania. Jego danymi wejściowymi są docelowa
wersja, czysty commit oraz polityka wydania. Zakończone wydanie ma dwa niezależnie
sprawdzane wyniki: opublikowany inwentarz pakietów oraz publiczne wydanie GitHub dla
tego samego tagu. Sam wypchnięty tag nie dowodzi żadnego z nich.

Dla nowego projektu najpierw [zarejestruj polecenie przestrzeni roboczej](#use-the-library-in-another-workspace).
Uruchamiaj je z katalogu głównego repozytorium, obok pliku blokady projektu.

## Wydawanie Xec {#release-xec}

Używaj przypiętego opublikowanego sterownika z katalogu głównego przestrzeni roboczej.
CLI wykrywa plik `.xec/commands/release.ts`. Utrzymuj graf pakietów w pnpm, a proces
budowania w istniejącym zadaniu projektu. Narzędzia Git, npm, pnpm, tar oraz
uwierzytelnione GitHub CLI muszą być dostępne. Sam Xec buduje się również przy użyciu
Bun oraz Zig 0.15.2.

### Publikacja do rejestru Omnitron {#private-registry}

Projekt określa miejsce docelowe w przepisie wydania. Adapter Omnitron używa
publicznych odczytów i lokalnego wydawcy dla zatwierdzonych zapisów. Rejestr akceptuje
wszystkie trzy zakresy projektu do odczytu bez tokena. Dla odbiorców stosuj
[instrukcje instalacji](../introduction/installation.md#project-installation).

Dla stabilnego wydania zarządzanego przekaż `--managed-registry` w kroku publikacji.
Lokalny kontroler dostarcza krótkotrwałe poświadczenie wyłącznie dla zatwierdzonego
przesłania. Utrzymuj wydawcę poza CI, repozytorium i budowaniem pakietu.

### Pełne wydanie GitHub i w rejestrze {#full-release}

Wybierz nieużywaną wersję i przejrzyj inwentarz oraz plan. Poniższe polecenia
zakładają, że projekt korzysta z rejestru Omnitron. Zastąp `VERSION` dokładną wersją,
bez wiodącego `v`.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

Przygotowanie zatwierdza aktualizacje wersji oraz dziennika zmian. Instaluje zamrożony
zrzut z wyłączonymi skryptami instalacyjnymi, uruchamia wybrane budowanie i sprawdza
archiwa przed utworzeniem tagu. Przekaż `--offline` do przygotowania, jeśli magazyn pnpm
posiada wszystkie zależności. Przejrzyj wynikowy commit oraz sumy kontrolne przed
wypchnięciem. Operacja push wysyła gałąź oraz dokładny tag atomowo. Poczekaj, aż
skonfigurowany przepływ pracy push dla tego commita zakończy się sukcesem.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Próbne uruchomienie raportuje dowody lokalne. Nie potrafi przewidzieć zdalnych
uprawnień, statusu CI ani stanu rejestru. Wysyłka sprawdza je osobno, przesyła
brakujące pakiety, weryfikuje archiwa i uzgadnia wydanie na GitHubie. Końcowe
potwierdzenie zapisuje oba źródła, wersję, commit, liczbę pakietów oraz adres URL.

W przypadku Xec najnowsze stabilne wydanie GitHub zleca również osobne wdrożenie
Pages. Sprawdź zadanie **verify** w uruchomieniu **Deploy Website** na gałęzi `main`,
aby potwierdzić, że witryna działa. W razie ponowienia lub aktualizacji dokumentacji
postępuj zgodnie z [przewodnikiem wdrażania witryny](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Dziennik zmian i notatki do wydania {#changelog-and-release-notes}

Zatwierdzaj zmiany pod pierwszym nagłówkiem `## Unreleased` w każdym odpowiednim pliku
`CHANGELOG.md`. Gdy zmieniają się wersje, przygotowanie przenosi te wpisy do sekcji
opatrzonej datą. Przejrzyj wynik w commicie wersji.

Notatki GitHub powstają z historii Git oraz inwentarza pakietów. Bez punktu
odniesienia obejmują zatwierdzoną historię. Aby uzyskać deltę wydania, przekaż
`--notes-from` z pełnym identyfikatorem commita poprzedniego opublikowanego wydania
podczas wysyłki lub odzyskiwania. Przy ponawianiu zachowuj ten sam punkt odniesienia.
Inna treść istniejącego wydania GitHub zatrzymuje operację.

## Opublikowany sterownik i ponowne użycie producenta {#published-driver}

Utrzymuj sterownik przypięty niezależnie od budowanych pakietów. Zachowaj katalog
`.release-artifacts/VERSION/COMMIT` oraz jego dziennik aż do zakończenia weryfikacji.
Odzyskiwanie wykorzystuje oryginalne archiwa. Projekty wymagające ponownego użycia
kosztownego producenta pomiędzy próbami akceptacji mogą użyć niskopoziomowej opcji
`retainProducer` w `prepareReleaseArtifacts`. Wymaga ona skrótu wszystkich zewnętrznych
danych wejściowych oraz osobnej funkcji akceptującej w zrzucie samych źródeł.

## Awarie i odzyskiwanie {#failure-and-recovery}

| Dowód | Działanie |
| --- | --- |
| Przygotowanie nie powiodło się przed zaplombowaniem | Usuń przyczynę, sprawdź commit wersji i powtórz przygotowanie. |
| Wypchnięty kandydat nie przeszedł wymaganego CI | Usuń przyczynę. Użyj nowej wersji dla zmienionych źródeł i pozostaw stary tag niezmienny. |
| Odpowiedź z przesyłania lub z GitHub została utracona | Powtórz identyczne polecenie wysyłki lub użyj `--resume` zamiast `--ship`. Zachowaj flagi rejestru i zakres notatek. |
| Wszystkie pakiety w rejestrze już istnieją, ale brakuje wydania GitHub | Użyj `--github-only --yes` z oryginalną zaplombowaną partią. Każdy artefakt w rejestrze musi przejść weryfikację przed zapisem na GitHub. |

Używaj `--github-only` wyłącznie wtedy, gdy wszystkie przesłania już się powiodły. Ta
operacja sprawdza dokładny tag oraz wszystkie bajty w rejestrze przed uzgodnieniem
GitHub. Pomija sprawdzenie przepływu pracy push i nigdy nie żąda wydawcy rejestru.
Pomiń `--managed-registry` nawet dla rejestru Omnitron.

Do odzyskiwania historycznego uruchom zainstalowany sterownik z flagą `--workspace`
wskazującą na czystą otagowaną kopię roboczą zawierającą oryginalne dowody wydania.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Udany podgląd nadal wymaga zaplombowanych archiwów, dokładnego zdalnego tagu oraz
ponownego odczytu z rejestru przy potwierdzeniu.

### Przesyłanie nadal oczekuje na rejestr {#an-upload-is-still-awaiting-the-registry}

Zachowaj dziennik. Porównaj integralność oraz pobrane bajty z rejestru z zaplombowanym
archiwum. Przekroczenie czasu sieciowego pozostawia nieznany rezultat. Uzgodnij stan
przed podjęciem kolejnej próby zapisu. Nigdy nie zastępuj istniejącej wersji innymi
bajtami.

Jeśli zgłoszony pakiet nadal nie jest widoczny po przekroczeniu czasu, `--resume` może
zatrzymać się z komunikatem `Upload outcome unknown`. Poczekaj, aż rejestr udostępni
archiwum, i ponów to samo polecenie. Sam brak pakietu nie upoważnia do kolejnego
przesłania. Tylko pasująca odmowa autoryzacji (`E401`, `ENEEDAUTH`, `E403` lub `EOTP`)
zezwala na nową próbę. Jeśli dziennik zawiera sprzeczne wyniki, zachowaj go wraz z
oryginalnymi archiwami do analizy. Nigdy nie usuwaj wpisów, aby wymusić ponowienie.

### Wznowienie, gdy GitHub odrzuca klucz SSH {#resume-when-github-rejects-the-ssh-key}

Sprawdź osobno `git ls-remote --tags origin` oraz `gh auth status`. Transport Git oraz
dostęp do API GitHub są niezależne. Przywróć zatwierdzoną tożsamość i powtórz przerwany
etap z oryginalnymi danymi wejściowymi.

## Użycie biblioteki w innej przestrzeni roboczej {#use-the-library-in-another-workspace}

Załóżmy, że przestrzeń robocza pnpm publikuje `@example/catalog` do npm. Oznacz jej
katalog główny jako `private`, jeśli służy wyłącznie do zarządzania przestrzenią
roboczą. Nadaj każdemu publicznemu pakietowi wersję oraz skrypt `build`. Wyklucz
wygenerowane dowody z Gita, dodając `node_modules/`, `.release-artifacts/`,
`.xec/cache/` oraz `.xec/.tmp/` do `.gitignore`. Zachowaj zaakceptowane archiwa i
dziennik na potrzeby ponownych prób.

[Skonfiguruj odczyty pakietów](../introduction/installation.md#project-installation)
i przypnij sterownik w katalogu głównym przestrzeni roboczej.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Zapisz poniższy kod jako `.xec/commands/release.ts`. Zastąp jednocześnie zakres,
wymagany pakiet oraz repozytorium GitHub. Wybierz przepływ pracy uruchamiany przy
wypchnięciach do gałęzi wydania. Przepływ pracy wyzwalany wyłącznie przez tagi lub
pull requesty nie spełnia tego warunku.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

Domyślne budowanie uruchamia publiczne przestrzenie robocze w kolejności zależności.
Podaj `build` tylko wtedy, gdy chcesz zastąpić ten proces budowania. Aby sprawdzić
faktycznie spakowane pliki przed zaplombowaniem, użyj
[typowanego weryfikatora archiwów](../scripting/basics/typescript-setup.md#complete-typescript-example)
jako `verifyArtifact`.

Docelowym rejestrem wydania jest domyślnie npm, nawet gdy pnpm instaluje zależności
z lustra. Dla zatwierdzonego zakresu Omnitron ustaw `registry` na
`https://registry.omnitron.dev/` i wykonaj kroki [wydania zarządzanego](#full-release).
Publikacja zarządzana wymaga stabilnej wersji i uruchamiana jest poza CI.

## Uruchomienie przepisu przez Xec {#run-the-recipe-through-xec}

Zatwierdź polecenie, manifesty, plik blokady oraz reguły ignorowania. Uruchom
poniższe lokalne sprawdzenia z czystej kopii roboczej. Zastąp `1.2.0` proponowaną
wersją.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Sprawdź inwentarz, repozytorium, rejestr oraz przepływ pracy. Lista pokazuje wszystkie
publiczne przestrzenie robocze. Plan sprawdza również zakres oraz wymagane pakiety.
Potwierdzaj każdy etap osobno. Dla przykładowego celu npm użyj tych poleceń ze
skonfigurowanym wydawcą npm oraz uwierzytelnionym GitHub CLI.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Wybór publicznego API {#public-release-api}

| Potrzeba | Publiczne API |
| --- | --- |
| Rejestracja kompletnego przepływu pracy pnpm z natywną pomocą i opcjami | `workspaceRelease` z `@xec-sh/cli/release` |
| Programowa inspekcja lokalnych dowodów Git i pakietów | `planRelease(root, version)` z `@xec-sh/ops/release`. Sprawdź `blockers` w wyniku. |
| Akceptacja archiwum specyficznego dla projektu | `PrepareReleaseOptions['verifyArtifact']` z `@xec-sh/ops/release` |
| Integracja istniejącego producenta pod jego własną blokadą wydania | `shipRelease` z `@xec-sh/ops/release` |

W ostatnim przypadku przekaż zaakceptowany inwentarz, dokładny commit, repozytorium,
notatki oraz politykę CI. Wywołanie zwrotne `publish` dostarczone przez wywołującego
uzgadnia brakujące przesłania. Osobne wywołanie zwrotne `verifyRegistry` musi sprawdzić
całą partię i rzucić wyjątek w razie jakiejkolwiek niezgodności. Tworzenie wydania
GitHub następuje dopiero po pomyślnym zakończeniu tej weryfikacji.

### Inspekcja archiwum lub akceptacja partii {#accept-a-batch}

Te interfejsy API są dostępne w Xec 0.13.10. Przed ich użyciem zaktualizuj wspólnie
przypięty sterownik oraz bibliotekę Ops.

Użyj `verifyArtifact`, gdy sprawdzenie dotyczy pojedynczego pakietu. Jego pola
`manifest` oraz `files` pochodzą z tego samego przebiegu walidacji, który sprawdził
spakowane punkty wejścia. Na przykład `files.has('binding.gyp')` wykrywa niejawne
natywne dane wejściowe instalacji bez uruchamiania kolejnego procesu tar. Ścieżki są
względne wobec katalogu głównego pakietu i wykluczają katalogi. Niezależny odbiorca
może wywołać `inspectPackedPackage(root, file, pkg, run)`, aby uzyskać tę samą parę.
Podczas odczytu wcześniej zaplombowanego pliku sprawdź oczekiwaną sumę SHA-512 za
pomocą `verifyReleaseArtifact(artifact)`.

Użyj `verifyArtifacts({ workspace, artifacts, run, signal })` do sprawdzenia
integracyjnego wymagającego kilku pakietów z jednego budowania. Uruchamia się ono
raz po pomyślnym zakończeniu wszystkich indywidualnych weryfikatorów. Wybierz archiwa
według nazwy pakietu z niemutowalnej listy, uruchom odbiorcę przez `run` i rzuć wyjątek
w razie jakiegokolwiek niepowodzenia. Xec ponownie sprawdza inwentarz oraz integralność
każdego archiwum przed jego zachowaniem. Anulowanie lub błąd sprawdzenia uniemożliwia
zaplombowanie. Podczas używania `retainProducer` umieść akceptację w jego wywołaniu
zwrotnym `verify`. To wywołanie zwrotne otrzymuje świeży zrzut źródeł i nie może być
łączone z żadnym z weryfikatorów przestrzeni roboczej.

### Sprawdzanie lokalnego postępu i dowodów CI {#release-evidence}

`publicationProgress(prepared, registry)` odczytuje lokalny dziennik dla jednego
miejsca docelowego. Zwraca liczniki `total`, `confirmed` i `unattempted`, nazwy dla
`waiting` i `uncertain` oraz nazwę pakietu i kod odmowy dla każdego wpisu `rejected`.
Nigdy nie przesyła danych ani nie kontaktuje się z rejestrem. Do niezależnego odczytu
z rejestru użyj `verifyPublishedRelease`.

Gdy przepływ pracy może zakończyć się sukcesem mimo pominiętych zadań, przekaż dokładne
nazwy wyświetlane zadań w `requiredCI.jobs`. Xec sprawdza jeden pomyślny wynik na nazwę
przy najnowszym wypchnięciu i upewnia się przed publikacją, że uruchomienie oraz próba
pozostały niezmienione. Dla osobno wybranej próby przepływu pracy wywołaj
`verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` po zweryfikowaniu jej
źródeł. Zduplikowane dopasowania, niekompletne listy zadań oraz przepływy pracy z
ponad 100 zadaniami zatrzymują sprawdzenie.

## Zobacz także {#see-also}

- [Moduły Ops](./index.md)
- [Pierwsza automatyzacja](../guides/automation/first-automation.md)
