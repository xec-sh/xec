---
title: "Połączenia i awarie"
description: "Zarządzaj dzierżawami połączeń SSH, anulowaniem oraz wynikami zdalnymi bez ponawiania niepewnych operacji."
slug: "/pl/docs/ssh/connections"
locale: "pl"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Połączenia i awarie {#connections-and-failures}

Udane połączenie ustanawia uwierzytelniony transport. Nie czyni to późniejszych poleceń transakcyjnymi. Odróżniaj błąd połączenia, jawny błąd zdalny oraz odpowiedź, która nigdy nie dotarła.

## Własność połączenia {#connection-ownership}

Każdy `SSHClient` jest właścicielem jednego transportu. Równoległe wywołania `connect` oraz zastąpienie działającego połączenia są odrzucane. Po zakończeniu wywołaj `dispose()`; uruchamia ono łagodne zamknięcie lokalne z ograniczonym czasowo wymuszonym czyszczeniem. Zniszczenie klienta nie jest dowodem na to, że proces zdalny się zatrzymał.

Użyj puli, gdy niezależne operacje powinny ponownie wykorzystywać uwierzytelnione połączenia:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Dzierżawa (lease) ma idempotentną metodę `release()`: dwukrotne jej wywołanie nie może zwolnić własności innego pożyczającego. Pojemność obejmuje połączenia w trakcie nawiązywania. Wycofanie (retirement) czeka na aktywnych pożyczających; czyszczenie bezczynnych połączeń nie przerywa ich pracy. Gdy cała pojemność jest aktywna lub zarezerwowana i żadne pasujące połączenie nie może zostać ponownie użyte, `acquire` odrzuca żądanie z kodem `ENOBUFS`; nie eksmituje aktywnych dzierżaw ani nie czeka w nieograniczonej globalnej kolejce. Jawne `pool.dispose()` kończy pozostałe połączenia i tunele w puli, więc przed jego wywołaniem dołącz i poczekaj na aktywne operacje.

Tożsamość puli obejmuje politykę uwierzytelniania i zaufania, w tym tożsamość wywołań zwrotnych, algorytmy oraz bajty klucza prywatnego. Rotacja pliku klucza nie pozwala więc pożyczyć połączenia uwierzytelnionego jego starą zawartością. Dostarczone z zewnątrz gniazda są wyłączne. Zanim połączenie z pamięci podręcznej zostanie ponownie wypożyczone, pula ponownie sprawdza bieżącą politykę zaufania hosta. Istniejące aktywne operacje nie są wstecznie unieważniane.

## Terminy i anulowanie {#deadlines-and-cancellation}

| Granica | Kontrola | Znaczenie |
| --- | --- | --- |
| Połączenie i weryfikacja hosta | `readyTimeout`, `signal` połączenia | Ograniczenie nawiązywania i oczekiwania na weryfikator |
| Zakolejkowane lub działające polecenie | `exec(..., { signal })` | Anulowanie przyjęcia lub posiadanego kanału |
| Potwierdzenie żądania polecenia | `channelOpenTimeoutMs` | Ograniczenie czasu na akceptację żądania przez serwer |
| Żądanie powłoki, podsystemu lub przekierowania | `timeoutMs`, `signal` | Ograniczenie otwierania i bezpieczne obsłużenie spóźnionych odpowiedzi |
| Aktywność SFTP | `operationTimeoutMs` | Ograniczenie bezczynności; postęp odnawia termin |
| Przyjmowanie SFTP | `maxPendingRequests` | Ograniczenie oczekujących żądań i strumieni |

Termin potwierdzenia nie jest limitem czasu trwania polecenia. Użyj `AbortSignal` z pożądanym limitem czasu polecenia. Anulowanie przed wysłaniem polecenia zgłasza `ABORT_ERR`. Po wysłaniu utrata dowodu zakończenia zgłasza `SSHOutcomeUnknownError`. Zamknięcie lokalnego kanału nie pozwala ustalić, czy zdalny zapis lub proces został cofnięty.

## Jawna obsługa wyników {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` jest czytelny maszynowo. `SSHOutcomeUnknownError` niesie `outcome: 'unknown'` i zachowuje swoją przyczynę. `SSHOutputLimitError` również niesie nieznany wynik, strumień oraz limit bajtów, a także ograniczone częściowe stdout/stderr. Traktuj częściowe wyjście jako dane aplikacji: może zawierać sekrety i nie należy go umieszczać w nieograniczonych logach diagnostycznych.

Pula może ponawiać błędy `ECONNRESET` i `EPIPE` podczas nawiązywania połączenia. Domyślnie wykonuje trzy dodatkowe próby z jednosekundowym opóźnieniem; do konfiguracji służą `autoReconnect`, `maxReconnectAttempts` oraz `reconnectDelay`. Nigdy nie powtarza już wysłanego polecenia. Odrzucenie uwierzytelniania, odrzucenie klucza hosta oraz anulowanie nie są przejściowymi błędami uprawnień, które można automatycznie ponawiać.

## Limity zasobów {#resource-limits}

Domyślnie klient dopuszcza osiem równoległych kanałów poleceń i najwyżej 256 oczekujących żądań. Te limity przyjmowania poleceń są w tej wersji stałe; inne rodzaje kanałów również zużywają pojemność sesji serwera. Domyślne buforowanie wyjścia poleceń wynosi 10 MiB na strumień. Limit czasu otwarcia żądania wynosi domyślnie 15 sekund; bezczynność SFTP domyślnie 30 sekund, przy maksymalnie 256 oczekujących żądaniach i strumieniach na podsystem. Dla dużych wyjść używaj strumieniowania z wyłączonym buforowaniem i zachowuj obsługę przeciwciśnienia (backpressure) po stronie odbiorcy.

Domyślne ustawienia puli to dziesięć połączeń, pięć minut czasu życia bezczynnego połączenia oraz jedna godzina maksymalnego czasu życia. Są to polityki przyjmowania i ponownego użycia, a nie zdalne limity czasu procesów. Zerowy czas życia wyłącza to konkretne wygasanie; nie wyłącza limitów pojemności.

## Zobacz też {#see-also}

- [Zaufanie i kryptografia](./security.md)
- [Kanały i pliki](./channels-and-files.md)
- [Obsługa błędów w Core](../core/execution-engine/features/error-handling.md)
- [Niezawodność celu SSH](../targets/ssh/reliability.md)
