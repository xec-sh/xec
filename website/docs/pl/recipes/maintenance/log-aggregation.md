---
title: "Agregacja logów"
description: "Przeglądanie i korelowanie logów poprzez skonfigurowane cele Xec"
slug: "/pl/docs/recipes/maintenance/log-aggregation"
locale: "pl"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Agregacja logów {#log-aggregation}

## Problem {#problem}

Incydent może obejmować pliki lokalne, hosty SSH, kontenery Docker oraz pody Kubernetes. Operatorzy potrzebują jawnego wyboru źródeł i użytecznych znaczników czasu bez przebudowywania systemu logowania aplikacji wewnątrz skryptu wdrożeniowego.

## Rozwiązanie {#solution}

Użyj polecenia `logs` w Xec do inspekcji. Osobno skonfigurowany kolektor i usługa składowania odpowiadają za trwałe dostarczanie, retencję oraz alertowanie. Samo przeglądanie strumienia nie jest dowodem, że każdy rekord dotarł do trwałego magazynu.

## Szybki przykład {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Kompletne przepisy agregacji logów {#complete-log-aggregation-recipes}

### Konfiguracja {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Poświadczenia celów oraz uprawnienia do odczytu przydzielaj osobno. Polecenia logów Docker i Kubernetes działają na kontrolerze posiadającym odpowiedniego klienta; nie są wykonywane wewnątrz docelowego kontenera.

### Agregacja logów z wielu źródeł {#multi-source-log-aggregation}

Aby uzyskać ograniczony widok incydentu, użyj ujętego w cudzysłów wzorca celu:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

Agregacja porządkuje rozpoznane znaczniki czasu; nie tworzy sztucznej synchronizacji zegarów. Wiersze bez rozpoznanego znacznika czasu pozostają powiązane ze swoim źródłem. Inspekcja wielu celów zachowuje pomyślnie pobrane wyjście i kończy polecenie błędem, jeśli którekolwiek z wybranych źródeł zawiedzie. Przejrzyj diagnostykę każdego źródła przed ogłoszeniem pełnego pokrycia.

Dla ścisłego skryptu oczekuj (`await`) na jedno polecenie dla każdego zadeklarowanego źródła. Błąd pojedynczego celu odrzuca polecenie:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Aby śledzić te same źródła na bieżąco, pozwól wspólnemu cyklowi życia wykonania zarządzać wszystkimi trzema procesami CLI:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Konfiguracja scentralizowanego stosu logowania {#setup-centralized-logging-stack}

Przechowuj zweryfikowaną deklarację wdrożenia w aplikacji. Przypnij wersje obrazów kolektora i magazynu, ogranicz adresy nasłuchiwania, skonfiguruj uwierzytelnianie oraz zdefiniuj tam kontrole kondycji i trwałe wolumeny. Xec uruchamia i weryfikuje tę deklarację:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` weryfikuje zadeklarowane kontrole kondycji kontenerów. Jedynie sonda dostarczania samej aplikacji może potwierdzić pełne przyjmowanie danych (end-to-end ingestion); Xec nie generuje niejawnie żadnej konfiguracji ELK ani Loki.

### Analiza logów i alertowanie {#log-analysis-and-alerting}

W przypadku już przechwyconego pliku NDJSON aplikacji zwaliduj każdy rekord przed jego zliczeniem. Ten przykład raportuje wyłącznie liczby; nie przekazuje potencjalnie wrażliwych komunikatów logów do innej usługi.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Progi alertów, poświadczenia powiadomień oraz deduplikacja należą do systemu monitorującego. Uszkodzony plik powoduje błąd tej analizy, zamiast po cichu zaniżać zaobserwowaną liczbę błędów.

## Przykłady użycia {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Dobre praktyki {#best-practices}

- Używaj ustrukturyzowanych rekordów aplikacji zawierających źródło, znacznik czasu oraz identyfikator korelacji.
- Odróżniaj znacznik czasu zdarzenia od czasu przyjęcia i rejestruj niepewność zegara.
- Utrzymuj polityki retencji i redagowania w kolektorze/magazynie, a nie w doraźnych skryptach powłoki.
- Weryfikuj dostarczanie za pomocą unikalnej sondy przed zaakceptowaniem wdrożenia systemu logowania.
- Ograniczaj zakres zapytań incydentowych oraz dostęp do odczytu logów.

## Rozwiązywanie problemów {#troubleshooting}

### Duży wolumen logów {#high-log-volume}

Sprawdź ciśnienie zwrotne (backpressure) kolektora, opóźnienie przyjmowania oraz użycie dysku. Zmień poziom logowania aplikacji poprzez jej wspieraną konfigurację. Nie kompresuj ani nie usuwaj plików nadal używanych przez działający proces zapisujący.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Brakujące logi {#missing-logs}

Najpierw sprawdź jedno nazwane źródło, następnie kolektor, a na końcu zapytanie do magazynu. Błąd źródła, nieprawidłowy znacznik czasu oraz puste pomyślne zapytanie to różne obserwacje. Zachowuj to rozróżnienie w raportach z incydentów.

## Powiązane tematy {#related-topics}

- [Kontrole kondycji](health-checks.md)
- [Kopie zapasowe i przywracanie](backup-restore.md)
- [Integracja z GitHub Actions](../integration/github-actions.md)
