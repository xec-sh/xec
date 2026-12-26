---
sidebar_position: 2
sidebar_label: "Szybki start"
title: "Szybki start"
description: "Uruchom skrypt, zdefiniuj zadanie, sprawdź konfigurację i wybierz cel"
slug: "/pl/docs/introduction/quick-start"
locale: "pl"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Szybki start {#quick-start}

Używaj Node.js 22.18.0 lub nowszego. W przypadku pojedynczego istniejącego polecenia zainstaluj Xec i przejdź od razu do [przykładu zadania](#project-configuration). Poniższy skrypt pokazuje, jak odczytać argument i przetworzyć wyjście polecenia.

## Instalacja w projekcie {#installation}

Skonfiguruj [rejestr projektu](./installation.md#project-installation) dla npm lub pnpm 12. Publiczne instalacje nie wymagają tokena. Uruchom polecenia npm w katalogu zawierającym `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Zatwierdź w repozytorium ustawienia rejestru projektu, manifest oraz plik blokady. Poniższe przykłady używają `npx xec` do uruchomienia lokalnego CLI. W przypadku pnpm użyj `pnpm exec xec`.

## Uruchamianie skryptu {#execute-a-script}

Utwórz plik `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec dostarcza zmienne globalne skryptu `$`, `args` oraz inne udokumentowane symbole. Referencja typów pomaga edytorowi je zrozumieć; nie uruchamia ona Xec. Jeśli uruchamiasz kod wewnątrz istniejącej aplikacji, zaimportuj `$` jawnie z `@xec-sh/core`.

Używaj TypeScriptu, gdy przepływ pracy wymaga parsowania danych, typowanych danych wejściowych, rozgałęzień lub bloku `try`/`finally`. Plik ładowany przez Xec działa z uprawnieniami procesu CLI; nie jest izolowany w piaskownicy.

## Nadaj nazwę powtarzalnej pracy {#project-configuration}

Utwórz plik `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` i `check` należą do tego projektu. `xec run` to wbudowane polecenie, które je uruchamia. Powitanie jest przekazywane przez zmienną środowiskową, zamiast stawać się częścią polecenia powłoki. Xec 0.13.10 przepuszcza także obsługiwane podstawienia poleceń YAML przez mechanizm eskejpowania argumentów Core. Utrzymuj tworzoną konfigurację jako zaufaną: zawarte w niej dosłowne polecenia i skrypty są kodem wykonywalnym.

## Wybór celu {#working-with-different-environments}

Dla istniejącego serwera SSH rozszerz tę samą konfigurację o:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Zweryfikuj i zapisz klucz hosta serwera zgodnie ze swoją procedurą zaufania SSH przed użyciem trybu ścisłego (strict mode). Następnie uruchom:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Dla istniejącego kontenera Docker lub poda Kubernetes odpowiednie wbudowane polecenia to:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Te dwa ostatnie polecenia wymagają pasujących definicji celów oraz działających zasobów. Xec nie tworzy aplikacji ani nie instaluje Node w celu wyłącznie dlatego, że jego nazwa pojawia się w wierszu poleceń.

## Jawna obsługa wyników {#error-handling}

W skrypcie Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Polecenia domyślnie odrzucają obietnicę przy niezerowym kodzie wyjścia. `.nothrow()` pozwala zbadać zakończony wynik polecenia; awarie transportu i niepewne zdalne zakończenie nadal wymagają własnej obsługi. Nie powtarzaj polecenia zmieniającego stan wyłącznie dlatego, że wywołujący utracił na nie odpowiedź.

## Rozbudowa interfejsu projektu {#creating-custom-commands}

Wybierz [dynamiczne polecenia](../commands/custom/creating-commands.md), gdy operatorzy potrzebują ustrukturyzowanych opcji, pomocy kontekstowej lub potwierdzenia. Implementację utrzymuj w funkcjach wielokrotnego użytku, a [potoków Ops](../ops/pipeline.md) używaj wtedy, gdy kroki wymagają jawnego grafu zależności. Żadne z tych rozwiązań nie wymaga alternatywnego narzędzia do uruchamiania powłoki.

`--dry-run` jest specyficzny dla wybranego polecenia. W wersji 0.13.10 podglądy skryptów i zadań nie wykonują programu. Konfiguracja wymagająca wartości wykonywalnych jest podczas podglądu odrzucana. Podgląd nie może dowieść łączności, kondycji usługi ani ostatecznego wyniku; zobacz [kontrakt `run`](../commands/built-in/run.md).

## Zobacz też {#see-also}

- [Twoja pierwsza automatyzacja](../guides/automation/first-automation.md) uruchamia nienadzorowany test katalogu.
- [Projektowanie przepływu pracy projektu](../guides/automation/workflow-design.md) dodaje sprawdzenie Ops z typowaną opcją.
- [Podstawowe pojęcia](./core-concepts.md): wykonanie, cele i własność.
- [Konfiguracja](../configuration/overview.md): pliki, profile i zmienne.
- [Zadania](../configuration/tasks/overview.md): obsługiwane zachowanie i ograniczenia zadań.
- [Dokumentacja `run`](../commands/built-in/run.md): argumenty i tryby wykonania.
