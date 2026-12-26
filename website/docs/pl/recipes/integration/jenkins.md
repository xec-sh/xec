---
title: "Integracja z Jenkins"
description: "Użyj tego samego zadania weryfikacyjnego Xec w deklaratywnych i skryptowych potokach Jenkins."
slug: "/pl/docs/recipes/integration/jenkins"
locale: "pl"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Integracja z Jenkins {#jenkins-integration-recipe}

## Odniesienie do implementacji {#implementation-reference}

`apps/xec/src/commands/run.ts` implementuje punkt wejścia skryptu; `packages/ops/src/pipeline/index.ts` dostarcza współdzielone kroki i wyniki.

## Przegląd {#overview}

Jenkins wybiera agenty, poświadczenia oraz granice zadań. Użyj
[współdzielonego zadania ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline),
aby zapewnić programistom oraz Jenkinsowi jedną listę sprawdzeń. Wybierz jeden z poniższych
stylów potoków.

## Potok deklaratywny {#declarative-pipeline}

### Podstawowy potok Jenkins {#basic-jenkins-pipeline}

Udostępnij agenta oznaczonego etykietą `node24` z Node 24 oraz wymaganymi narzędziami.
Te przykłady używają npm. Zatwierdź w repozytorium [ustawienia rejestru projektu](../../introduction/installation.md#project-installation),
przypiętą zależność `@xec-sh/cli` oraz plik blokady npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Ten przykład używa kroków agenta Unix. Na agencie Windows użyj kroku `bat` lub `powershell` w Jenkinsie. Zobacz [składnię potoków Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) dla zainstalowanych dyrektyw i wtyczek.

## Zaawansowany potok z Dockerem {#advanced-pipeline-with-docker}

### Wieloetapowy potok Docker {#multi-stage-docker-pipeline}

Użyj zweryfikowanego agenta obsługującego Docker, gdy aplikacja faktycznie buduje lub wdraża obrazy. Skrót obrazu oraz akceptację artefaktów utrzymuj w skrypcie wdrożeniowym Xec aplikacji. Uruchamianie Xec wewnątrz kontenera nie zapewnia automatycznie bezpiecznego dostępu do demona Docker na hoście.

## Potok skryptowy {#scripted-pipeline}

### Dynamiczne generowanie potoku {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Ogranicz dynamicznie wybierane etapy do zweryfikowanych danych projektu. Nie konstruuj kodu powłoki z treści pull requestów.

## Współdzielona biblioteka Jenkins {#jenkins-shared-library}

### Biblioteka potoków Xec {#xec-pipeline-library}

Wybór agentów oraz powiązanie poświadczeń trzymaj we współdzielonej bibliotece. Wywołaj
`npx --no-install xec run ci` z pobranego repozytorium projektu. Zmiana
sprawdzeń wymaga wtedy jednego przeglądu w repozytorium projektu.

## Potok Blue Ocean {#blue-ocean-pipeline}

### Wizualna konfiguracja potoku {#visual-pipeline-configuration}

Nazywaj etapy Jenkinsa zgodnie z istotnymi granicami, takimi jak instalacja, weryfikacja i aktywacja. Ustrukturyzowane zdarzenia potoku Xec opisują kroki wewnątrz etapu. Przeglądarka zmienia prezentację, a nie kontrakt wykonania.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC z zadaniami Xec {#jcasc-with-xec-jobs}

Zarządzaj etykietami agentów, poświadczeniami i konfiguracją zadań za pomocą zainstalowanych wtyczek Jenkins Configuration as Code oraz wtyczek zadań. Xec nie dostarcza osobnego schematu JCasC. Waliduj konfigurację względem dokładnych wersji wtyczek na danym kontrolerze.

## Zarządzanie poświadczeniami {#credentials-management}

### Używanie poświadczeń Jenkins {#using-jenkins-credentials}

W osobnym chronionym zadaniu wiąż poświadczenia tylko na czas uruchamiania
zatwierdzonego [polecenia projektu](../../commands/custom/creating-commands.md).
Ten przykład zakłada zdefiniowane w projekcie polecenie `activate`, które weryfikuje
zweryfikowane wydanie stagingowe. Nigdy nie uruchamiaj tego zadania na niezaufanej gałęzi roboczej.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Polecenie odczytuje `process.env.DEPLOY_TOKEN` i musi utrzymywać je poza logami. Uprawnienia wdrożeniowe nadal należą do skonfigurowanego dostawcy.

## Monitorowanie wydajności {#performance-monitoring}

### Zbieranie metryk potoku {#pipeline-metrics-collection}

Rejestruj czas trwania oraz status wyjścia etapu weryfikacji. Gdy zadanie
już używa [potoku Ops](../../ops/pipeline.md), jego wynik uruchomienia zawiera również
`duration`, `status` oraz rozbicie na poszczególne kroki. Zbieraj te dane z
oryginalnego wywołania. Zachowaj status niepowodzenia, nawet jeśli wysłanie metryk się powiedzie.

## Agenty Jenkins z Xec {#jenkins-agents-with-xec}

### Konfiguracja agenta Docker {#docker-agent-configuration}

Zbuduj obraz agenta ze zweryfikowanego obrazu bazowego Node 24 i przypnij jego skrót w Jenkinsie. Instaluj zależności projektu z pliku blokady podczas zadania. Przechowuj klucze SSH, poświadczenia rejestru oraz chmury poza obrazem.

### Agent Kubernetes {#kubernetes-agent}

Wtyczka Jenkins Kubernetes jest właścicielem poda agenta. Jego konto usługi musi odpowiadać wymaganemu dostępowi zadania, a limity zasobów powinny odzwierciedlać zadeklarowaną współbieżność. Agent Kubernetes nie jest automatycznie celem wdrożenia.

## Konfiguracja Xec dla Jenkins {#xec-configuration-for-jenkins}

Przed zmianą konfiguracji agenta odtwórz zadanie z katalogu głównego repozytorium
na tej samej wersji Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Jeśli brakuje `ci`, sprawdź deklarację zadania oraz katalog roboczy.

## Charakterystyka wydajności {#performance-characteristics}

### Wydajność potoku {#pipeline-performance}

Mierz oddzielnie instalację pakietów, kompilację, testy i transfer. Ponownie wykorzystuj zweryfikowane artefakty oraz pamięć podręczną pobierania pakietów bez buforowania poświadczeń ani mutowalnego stanu instalacji.

### Wskazówki optymalizacyjne {#optimization-tips}

Zrównoleglaj niezależne zadania weryfikacyjne w granicach pojemności agenta. Serializuj mutacje jednej instalacji. Nie uruchamiaj jednocześnie macierzy Jenkins oraz nieograniczonej wewnętrznej puli workerów na tej samej maszynie.

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

Zweryfikuj wersję Node agenta, instalację z pliku blokady, katalog główny projektu oraz zakres poświadczeń dostawcy. Jeśli zadanie zostanie przerwane, poczekaj na należące do niego czyszczenie i sprawdź zapisany stan celu przed ponownym uruchomieniem wdrożenia.

## Powiązane przepisy {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Wdrożenie Docker](../deployment/docker-deploy.md)

## Zobacz też {#see-also}

- [API potoków](../../ops/pipeline.md)
- [Polecenie CLI Run](../../commands/built-in/run.md)
