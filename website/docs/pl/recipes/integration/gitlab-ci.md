---
title: "Przepis integracji z GitLab CI"
description: "Ponowne wykorzystanie zablokowanego zadania weryfikacji Xec i utrzymanie dostępu produkcyjnego w osobnym zadaniu GitLab."
slug: "/pl/docs/recipes/integration/gitlab-ci"
locale: "pl"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Przepis integracji z GitLab CI {#gitlab-ci-integration-recipe}

## Odwołania do implementacji {#implementation-reference}

[Polecenie run](../../commands/built-in/run.md) wykonuje zadanie projektu.
Do obsługi jawnych zależności między operacjami wewnątrz zadania (job) użyj [API Pipeline](../../ops/pipeline.md).

## Przegląd {#overview}

Zadeklaruj współdzielone [zadanie ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
w `.xec/config.yaml`. Ten przykład wykorzystuje `npm`. Zatwierdź
[ustawienia rejestru projektu](../../introduction/installation.md#project-installation),
plik `package.json` z dokładną zależnością CLI oraz `package-lock.json`. GitLab zapewnia runnery, artefakty zadań, chronione zmienne oraz harmonogramy.

## Podstawowa konfiguracja GitLab CI {#basic-gitlab-ci-configuration}

### Prosty potok z Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Przypnij skrót (digest) wybranego obrazu runnera, aby zapewnić niezmienne dane wejściowe CI. Waliduj zmiany przepływu pracy za pomocą [narzędzi konfiguracji CI w GitLab](https://docs.gitlab.com/ci/yaml/).

## Zaawansowana konfiguracja potoku {#advanced-pipeline-configuration}

### Wdrożenie wielośrodowiskowe {#multi-environment-deployment}

Poniższy przykład zakłada istnienie chronionego polecenia projektowego o nazwie `activate`.
Rejestruj je wyłącznie wtedy, gdy producent artefaktów potrafi dostarczyć zatwierdzone wydanie wraz z jego skrótem (digest). Powyższe zadanie weryfikacji uruchamia testy i nie tworzy żadnego wydania.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

Polecenie musi odrzucać brakujące dowody wydania i weryfikować artefakt przed aktywacją. Skonfiguruj chronione poświadczenia oraz środowisko wdrożeniowe przed włączeniem tego zadania. Grupa zasobów (resource group) serializuje zadania w obrębie tego projektu.

## Konfiguracja GitLab Runner {#gitlab-runner-configuration}

### Konfiguracja wykonawcy Docker {#docker-executor-setup}

Wybierz utrzymywany obraz runnera z Node 24 zawierający narzędzia wymagane przez zadanie. Sam obraz Node nie zawiera automatycznie narzędzi Docker, kubectl, Helm ani narzędzi CLI chmury. Dostarczaj je w zweryfikowanym obrazie runnera zamiast instalować zmienne narzędzia wewnątrz każdego skryptu.

### Wykonawca Kubernetes {#kubernetes-executor}

Runner zarządza tożsamością własnego poda oraz limitami zasobów. Przyznaj zadaniu wyłącznie taki dostęp do przestrzeni nazw, jakiego wymaga jego wdrożenie. Nie montuj nieograniczonego gniazda Dockera z hosta ani pliku kubeconfig z uprawnieniami `cluster-admin` tylko po to, aby uruchomić Xec.

## Zarządzanie sekretami {#secret-management}

### Korzystanie ze zmiennych GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Używaj chronionych (protected), maskowanych (masked) lub plikowych zmiennych dla poświadczeń stosownie do potrzeb; nie wypisuj ich wartości ani nie zrzucaj środowiska procesu.

### Integracja z Vault {#vault-integration}

Skorzystaj ze skonfigurowanej w runnerze integracji z zewnętrznym magazynem sekretów, aby zmaterializować ograniczone poświadczenie. Xec korzysta z wynikowego pliku lub zmiennej środowiskowej. Wymiana tokenów, odbiorca (audience) oraz polityka zaufania należą do tej integracji; skrypt nie może tworzyć własnej, nieuwierzytelnionej ścieżki odczytu z Vault.

## Monitorowanie i powiadomienia {#monitoring-and-notifications}

### Powiadomienia o statusie potoku {#pipeline-status-notifications}

Preferuj wbudowaną integrację powiadomień dostawcy. Niestandardowy webhook musi sprawdzać swoją odpowiedź i utrzymywać adres URL poza logami:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Uruchamiaj to w fazie finalizacji dostawcy; nie pozwól, aby udane wysłanie powiadomienia zastąpiło pierwotną porażkę zadania.

## Strategie buforowania {#caching-strategies}

### Wydajna konfiguracja pamięci podręcznej {#efficient-caching-configuration}

Buforuj pobrane pakiety menedżera pakietów za pomocą klucza pliku blokady (lockfile), jak pokazano wyżej. Trzymaj poświadczenia oraz zmienny stan wdrożeń poza pamięcią podręczną. Odtworzona pamięć podręczna nie zastępuje instalacji z pliku lockfile ani weryfikacji artefaktu.

## Optymalizacja wydajności {#performance-optimization}

### Równoległe wykonywanie zadań {#parallel-job-execution}

Używaj zadań GitLab dla niezależnych systemów/środowisk uruchomieniowych lub odłamków (shards) testowych, a współdzielonego `Pipeline` z Xec dla kroków wewnątrz zadania. Unikaj zwielokrotniania obu poziomów współbieżności ponad pojemność runnera.

## Funkcje specyficzne dla GitLab {#gitlab-specific-features}

### Potoki Merge Request {#merge-request-pipelines}

Uruchamiaj weryfikację dla żądań połączenia (merge requests) bez eksponowania produkcyjnych poświadczeń. Potok Merge Request nie stanowi upoważnienia do wdrożenia jego kodu źródłowego do chronionego środowiska.

### Dynamiczne potoki podrzędne {#dynamic-child-pipelines}

Generuj konfigurację podrzędną wyłącznie na podstawie zweryfikowanych danych repozytorium i waliduj ją parserem GitLab. Utrzymuj wykonywanie zadań Xec w jawnym punkcie wejścia skryptu zadania podrzędnego; nie wykonuj dowolnej konfiguracji jako JavaScript.

## Konfiguracja Xec dla GitLab {#xec-configuration-for-gitlab}

Po instalacji przez `npm ci` wykonaj podgląd tego samego zadania z katalogu głównego projektu.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Utrzymuj listę sprawdzeń wewnątrz zadania. Zadanie GitLab definiuje, kiedy jest ono uruchamiane i kto może konsumować jego wyniki.

## Charakterystyka wydajności {#performance-characteristics}

### Wydajność potoku {#pipeline-performance}

Mierz osobno czasy trwania instalacji, budowania, testów i dostarczania. Wykorzystuj ponownie zaakceptowany artefakt po weryfikacji zamiast powtarzać budowanie podczas publikacji.

### Wykonywanie zadań {#job-execution}

Ustawiaj limity czasu zadań dostawcy oraz limity czasu operacji na podstawie zmierzonej pracy. Anulowanie musi zaczekać na posprzątanie własnych procesów, zanim inne zadanie ponownie użyje tej samej instalacji.

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

Brakujące CLI wskazuje na niekompletną instalację z pliku lockfile. Błąd rozwiązywania celu wskazuje na brakującą konfigurację projektu. Błąd autoryzacji w chmurze należy do kontraktu poświadczeń zadania. Diagnozuj warstwę, która zawiodła, zamiast ponawiać całe wdrożenie.

## Powiązane przepisy {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Wdrożenie Node.js](../deployment/node-app-deploy.md)

## Zobacz także {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Konfiguracja](../../configuration/overview.md)
