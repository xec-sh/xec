---
title: "Książka kucharska przepisów Xec"
description: "Praktyczne przepisy i rzeczywiste przykłady typowych zastosowań Xec"
slug: "/pl/docs/recipes"
locale: "pl"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Książka kucharska przepisów Xec {#xec-recipes-cookbook}

Witamy w Książce kucharskiej przepisów Xec — zbiorze przepisów gotowych do adaptacji w typowych zadaniach automatyzacji z wykorzystaniem uniwersalnego systemu wykonywania poleceń Xec.

## 📚 Kategorie przepisów {#-recipe-categories}

### 🚀 [Wdrożenia](deployment/node-app-deploy.md) {#-deployment}
Strategie wdrażania i jawne kryteria akceptacji

- **[Wdrażanie aplikacji Node.js](deployment/node-app-deploy.md)** - Wdrażaj aplikacje Node.js z weryfikowanym przejściem
- **[Wdrażanie stron statycznych](deployment/static-site-deploy.md)** - Wdrażaj do sieci CDN, S3, Nginx i innych
- **[Wdrażanie kontenerów Docker](deployment/docker-deploy.md)** - Orkiestracja kontenerów i zarządzanie nimi
- **[Wdrażanie na Kubernetes](deployment/k8s-deploy.md)** - Wdrażaj na klastry Kubernetes z użyciem Helm

### 🔧 [Utrzymanie](maintenance/backup-restore.md) {#-maintenance}
Utrzymanie systemów i niezawodność operacyjna

- **[Agregacja logów](maintenance/log-aggregation.md)** - Sprawdzaj źródła i weryfikuj scentralizowane dostarczanie
- **[Kopie zapasowe i odtwarzanie](maintenance/backup-restore.md)** - Kompleksowe strategie tworzenia kopii zapasowych
- **[Kontrole kondycji (Health Checks)](maintenance/health-checks.md)** - Monitorowanie usług i alarmowanie
- **[Odnawianie certyfikatów](maintenance/certificate-renewal.md)** - Zarządzanie certyfikatami SSL/TLS

### 💻 [Programowanie](development/database-setup.md) {#-development}
Przepływy deweloperskie i konfiguracja środowiska

- **[Konfiguracja bazy danych](development/database-setup.md)** - Lokalna konfiguracja bazy danych
- **[Mockowanie API](development/api-mocking.md)** - Serwery mockujące do celów programistycznych
- **[Generowanie danych testowych](development/test-data.md)** - Generowanie deterministycznych fikstur testowych
- **[Przepływy z Hot Reload](development/hot-reload.md)** - Praca na żywo z przeładowywaniem w locie

### 🔌 [Integracje](integration/github-actions.md) {#-integration}
Integracje z zewnętrznymi usługami i narzędziami

- **[GitHub Actions](integration/github-actions.md)** - CI/CD z użyciem GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** - Potoki GitLab CI/CD
- **[Jenkins](integration/jenkins.md)** - Automatyzacja w Jenkinsie
- **[Usługi AWS](integration/aws-integration.md)** - Integracja z usługami AWS

## 🎯 Jak korzystać z tej książki kucharskiej {#-how-to-use-this-cookbook}

### Struktura przepisu {#recipe-structure}

Każdy przepis ma spójną strukturę:

1. **Problem** - Rozwiązywane wyzwanie
2. **Rozwiązanie** - Jak Xec rozwiązuje ten problem
3. **Szybki przykład** - Minimalny działający przykład
4. **Kompletny przepis** - Pełna implementacja ze wszystkimi szczegółami
5. **Przykłady użycia** - Typowe wzorce zastosowań
6. **Dobre praktyki** - Zalecane podejścia
7. **Rozwiązywanie problemów** - Częste błędy i ich rozwiązania
8. **Powiązane tematy** - Odnośniki do pokrewnych przepisów

### Weryfikacja kodu {#code-verification}

Przykłady w JavaScript i TypeScript są sprawdzane względem publicznych typów Xec. Polecenia korzystające ze zdalnych usług, baz danych lub dostawców chmury wymagają również wskazanych narzędzi, danych uwierzytelniających oraz skryptów należących do aplikacji. Samo sprawdzanie typów nie daje gwarancji wdrożenia produkcyjnego ani odtworzenia z kopii: uruchom sprawdzenia akceptacyjne każdego przepisu w docelowym środowisku.

### Pierwsze kroki {#getting-started}

1. **Wybierz przepis**, który odpowiada Twojemu przypadkowi użycia
2. **Skopiuj konfigurację** do swojego pliku `.xec/config.yaml`
3. **Dostosuj skrypty** do własnych wymagań
4. **Uruchom polecenia** zgodnie z przykładami użycia

## 🔍 Znajdowanie odpowiedniego przepisu {#-finding-the-right-recipe}

### Według przypadku użycia {#by-use-case}

**Wdrażanie aplikacji:**
- Aplikacje webowe → [Wdrażanie Node.js](deployment/node-app-deploy.md)
- Strony statyczne → [Wdrażanie stron statycznych](deployment/static-site-deploy.md)
- Aplikacje kontenerowe → [Wdrażanie Docker](deployment/docker-deploy.md)
- Mikroserwisy → [Wdrażanie Kubernetes](deployment/k8s-deploy.md)

**Zarządzanie infrastrukturą:**
- Zarządzanie logami → [Agregacja logów](maintenance/log-aggregation.md)
- Ochrona danych → [Kopie zapasowe i odtwarzanie](maintenance/backup-restore.md)
- Monitorowanie → [Kontrole kondycji](maintenance/health-checks.md)
- Certyfikaty SSL → [Odnawianie certyfikatów](maintenance/certificate-renewal.md)

**Przepływy programistyczne:**
- Praca lokalna → [Hot Reload](development/hot-reload.md)
- Konfiguracja baz danych → [Konfiguracja bazy danych](development/database-setup.md)
- Rozwój API → [Mockowanie API](development/api-mocking.md)
- Testowanie → [Generowanie danych testowych](development/test-data.md)

**Automatyzacja CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Integracja z Jenkinsem](integration/jenkins.md)
- AWS → [Integracja z AWS](integration/aws-integration.md)

### Według technologii {#by-technology}

**Technologie kontenerowe:**
- Docker → [Wdrażanie Docker](deployment/docker-deploy.md)
- Kubernetes → [Wdrażanie Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → Zobacz przepisy dotyczące wdrażania Docker

**Platformy chmurowe:**
- AWS → [Integracja z AWS](integration/aws-integration.md), [Wdrażanie stron statycznych](deployment/static-site-deploy.md)
- Google Cloud → Zobacz przepisy dla Kubernetes i Docker
- Azure → Możliwość adaptacji ze wzorców dla AWS

**Bazy danych:**
- PostgreSQL → [Kopie zapasowe i odtwarzanie](maintenance/backup-restore.md)
- MySQL → [Konfiguracja bazy danych](development/database-setup.md)
- MongoDB → [Konfiguracja bazy danych](development/database-setup.md)
- Redis → [Konfiguracja bazy danych](development/database-setup.md)

## 💡 Typowe wzorce {#-common-patterns}

### Wykonywanie równoległe {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Obsługa błędów {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Śledzenie postępu {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Ponowne użycie połączeń {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Dodawanie własnych przepisów {#-contributing-recipes}

Zachęcamy do współtworzenia! Aby dodać nowy przepis:

1. **Trzymaj się struktury** - Użyj istniejących przepisów jako szablonów
2. **Przetestuj swój kod** - Upewnij się, że wszystkie przykłady działają
3. **Dokładnie opisz szczegóły** - Uwzględnij wszystkie niezbędne informacje
4. **Odwołuj się do implementacji** - Linkuj do rzeczywistych plików źródłowych Xec
5. **Wyślij PR** - Dołącz opis przypadku użycia

## 🔗 Szybkie odnośniki {#-quick-links}

- [Dokumentacja Xec Core](../core/execution-engine/overview.md)
- [Dokumentacja poleceń](../commands/overview.md)
- [Przewodnik konfiguracji](../configuration/overview.md)
- [Kluczowe pojęcia](../introduction/core-concepts.md)

## 📊 Statystyki przepisów {#-recipe-statistics}

Książka kucharska dzieli przepisy na wdrażanie, utrzymanie, programowanie i integrację. Przykłady wykorzystują współdzielone API wykonywania, konfiguracji i cyklu życia Xec; schematy specyficzne dla aplikacji oraz polityki usług pozostają jawnymi danymi wejściowymi.

## 🚦 Dojrzałość przepisów {#-recipe-maturity}

Dobieraj kryteria akceptacji pod kątem rzeczywistego celu: pomyślne zakończenie procesu, zdrowy kontener, osiągalny punkt końcowy HTTP i zwalidowane dane aplikacji to odrębne gwarancje. Dostosuj i przetestuj wybrany przepis przed włączeniem zautomatyzowanych zmian produkcyjnych. Zachowaj ścieżkę odzyskiwania odpowiednią dla zmienianych danych i usługi.

## 🎓 Ścieżka nauki {#-learning-path}

### Początkujący {#beginner}
1. Zacznij od [Hot Reload](development/hot-reload.md) dla pracy lokalnej
2. Poznaj [Wdrażanie stron statycznych](deployment/static-site-deploy.md)
3. Zbadaj integrację z [GitHub Actions](integration/github-actions.md)

### Średnio zaawansowany {#intermediate}
1. Opanuj [Wdrażanie Node.js](deployment/node-app-deploy.md)
2. Wdróż [Agregację logów](maintenance/log-aggregation.md)
3. Skonfiguruj [Kopie zapasowe i odtwarzanie](maintenance/backup-restore.md)

### Zaawansowany {#advanced}
1. Wdrażaj z użyciem [Docker](deployment/docker-deploy.md)
2. Orkiestruj z [Kubernetes](deployment/k8s-deploy.md)
3. Buduj kompletne potoki CI/CD

## 🆘 Uzyskiwanie pomocy {#-getting-help}

- **Dokumentacja**: Sprawdź szczegółową dokumentację każdego przepisu
- **Przykłady**: Przejrzyj pełne przykłady zawarte w każdym przepisie
- **Rozwiązywanie problemów**: Każdy przepis zawiera sekcję rozwiązywania problemów
- **Wsparcie**: Otwórz zgłoszenie (issue) dla problemów specyficznych dla danego przepisu

---

*Ta książka kucharska jest stale aktualizowana o nowe przepisy i ulepszenia. Wszystkie przepisy są testowane względem bieżącej implementacji Xec i spełniają wymóg wysokiej precyzji dokumentacji.*
