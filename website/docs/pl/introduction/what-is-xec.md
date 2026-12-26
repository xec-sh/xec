---
sidebar_position: 2
sidebar_label: "Czym jest Xec?"
title: "Czym jest Xec?"
description: "Zestaw narzędzi TypeScript do wykonywania poleceń, projektowych CLI i przepływów operacyjnych"
slug: "/pl/docs/introduction/what-is-xec"
locale: "pl"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# Czym jest Xec? {#what-is-xec}

Xec to zestaw narzędzi TypeScript do pracy wokół aplikacji: skryptów, poleceń projektu, interfejsów terminalowych, orkiestracji i wydań. Jego biblioteka Core wykonuje polecenia lokalnie, przez SSH, w kontenerach Docker oraz w podach Kubernetes za pośrednictwem jednego API.

## Problem, który rozwiązuje {#the-problem-xec-solves}

Przepływ operacyjny często zaczyna się od kilku poleceń. Z czasem obrasta w parametry, wiele celów, parsowanie wyjścia, sprawdzenia i mechanizmy odzyskiwania. Utrzymywanie oddzielnych fragmentów skryptów powłoki, klientów SSH i implementacji CI sprawia, że zachowanie systemu jest trudne do przeglądu i ponownego użycia.

Xec pozwala umieścić taki przepływ pracy w zwykłym kodzie i nadaje mu publiczny interfejs projektu. Ta sama funkcja może obsługiwać akcję wiersza poleceń i zautomatyzowanego wywołującego, z jawnym celem oraz wynikiem zamiast procedury dostępnej wyłącznie dla agenta.

## Używaj tyle, ile potrzebuje projekt {#the-xec-solution}

| Warstwa | Odpowiedzialność |
| --- | --- |
| Biblioteka Core | Tworzenie i wykonywanie poleceń; udostępnianie wyjścia i błędów. |
| Skrypty CLI | Uruchamianie automatyzacji w TypeScript bez osobnego kroku kompilacji skryptów. |
| Konfiguracja/zadania | Nazywanie środowisk i powtarzalnych akcji projektu. |
| Polecenia dynamiczne | Prezentowanie argumentów, pomocy i decyzji operatorskich. |
| Ops | Komponowanie potoków, przepływów pracy, wdrożeń i operacji wydawniczych. |
| Kit | Zapewnianie spójnego interfejsu terminalowego. |

Repozytorium wyłącznie lokalne może korzystać z interfejsu zadań Xec i skryptów TypeScript. Wiele zdalnych celów nie jest warunkiem wstępnym. Odwrotnie — aplikacja może używać Core bez przyjmowania konfiguracji czy CLI Xec.

## Co gwarantuje wspólne API — a czego nie {#core-concepts}

Tagowane szablony poleceń bezpiecznie cytują interpolowane wartości dla wybranej powłoki. Wyniki wykonania udostępniają kod wyjścia oraz przechwycone wyjście. Adaptery celów utrzymują wykonywanie lokalne, SSH, Docker i Kubernetes za wspólnym interfejsem.

O dostępnych narzędziach, składni powłoki, ścieżkach i uprawnieniach dostępu nadal decyduje docelowe środowisko. Typy nie autoryzują zmian w infrastrukturze. Sam kod wyjścia nie dowodzi gotowości aplikacji ani możliwości odzyskania sprawności. Łańcuchy powłoki wczytywane z YAML są zaufanym tekstem wykonywalnym, a nie API tagowanych szablonów.

## Gdzie pasują inne narzędzia {#when-should-you-use-xec}

Używaj Xec do orkiestracji narzędzi, które już są właścicielami stanu: narzędzia budowania pakietów dla grafu budowania, systemu aprowizacji dla pożądanej infrastruktury oraz menedżera usług takiego jak Omnitron dla procesów długotrwałych. Runner zadań Xec nie jest trwałym rozproszonym harmonogramem ani nadzorcą aplikacji.

[Przewodnik przypadków użycia](./when-to-use.md) wyjaśnia, która warstwa pasuje do danego scenariusza. [Szybki start](./quick-start.md) zaczyna od lokalnego skryptu i kompletnej konfiguracji zadań, bez zakładania istnienia infrastruktury produkcyjnej.

## Zobacz też {#see-also}

- [Szybki start](./quick-start.md).
- [Kluczowe pojęcia](./core-concepts.md).
- [Ekosystem pakietów](./ecosystem.md).
- [Projektowanie przepływu pracy w projekcie](../guides/automation/workflow-design.md).
