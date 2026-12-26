---
title: "Adapter SSH"
description: "API SSH w Xec, zasady własności zasobów oraz odnośniki do pełnych przewodników użycia."
slug: "/pl/docs/core/execution-engine/adapters/ssh-adapter"
locale: "pl"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# Adapter SSH {#ssh-adapter}

Używaj celu SSH do wykonywania poleceń, przesyłania plików i tworzenia tuneli.
Adapter odpowiada za budowanie poleceń, dostarczanie wyjścia i wyniki wykonania;
`@xec-sh/ssh` odpowiada za zaufanie hosta, pulę połączeń oraz cykl życia kanałów.
Wydana wersja 0.13.0 usuwa zduplikowane mechanizmy niskopoziomowe z pakietu Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Własność i wynik |
| --- | --- |
| `$.ssh(target)` | Wywoływalny kontekst celu; metody konfiguracyjne zachowują cel oraz helpery SSH. |
| `uploadFile`, `downloadFile` | Transfer SFTP z obsługą anulowania, limitami bezczynności i utrzymaną dzierżawą z puli połączeń. |
| `uploadDirectory`, `downloadDirectory` | Ograniczone współbieżne kopiowanie, obejmujące ukryte pliki i puste katalogi; odrzuca niekompletne transfery. |
| `tunnel`, `reverseTunnel` | Jawny cel, potwierdzenie zamknięcia, obietnica `closed` oraz utrzymana dzierżawa połączenia. |
| `SSHClient` z `@xec-sh/ssh` | Zaawansowany klient do obsługi kanałów, SFTP, własnego uwierzytelniania, podsystemów i przekierowywania portów. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Publiczne kontrakty Xec; bez dodatkowych zależności typów warstwy transportowej. |

Przerwane polecenie może mieć nieznany rezultat. Xec raportuje taki stan i nie
ponawia polecenia automatycznie. Transfer może pozostawić częściowy wynik w miejscu
docelowym. Przed zaprojektowaniem mechanizmu odzyskiwania przeczytaj dokumentację
[Niezawodność i własność](../../../targets/ssh/reliability.md).

- [Przegląd celu SSH](../../../targets/ssh/overview.md): polecenia, operacje na plikach i zdarzenia.
- [Konfiguracja połączenia](../../../targets/ssh/connection-config.md): czas życia puli połączeń i limity czasu.
- [Uwierzytelnianie](../../../targets/ssh/authentication.md): klucze, agenci i weryfikacja hosta.
- [Powłoki interaktywne](../../../targets/ssh/interactive-shell.md): PTY, zmiana rozmiaru i anulowanie.
- [Tunelowanie](../../../targets/ssh/tunneling.md): przekierowywanie lokalne i zwrotne.
- [Operacje wsadowe](../../../targets/ssh/batch-operations.md): wiele celów i współbieżność.
- [Bezpieczeństwo sudo](../../../targets/ssh/sudo-security.md): eskalacja uprawnień i przekazywanie danych uwierzytelniających.
