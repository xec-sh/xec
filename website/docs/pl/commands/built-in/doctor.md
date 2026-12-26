---
title: "doctor"
description: "Sprawdź środowisko, w którym uruchamiany jest xec"
slug: "/pl/docs/commands/built-in/doctor"
locale: "pl"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Raportuje stan maszyny i projektu, w którym za chwilę zostanie uruchomiony xec.

## Składnia {#synopsis}

```bash
xec doctor [options]
```

## Opis {#description}

Wszystko, co raportuje to polecenie, powodowało wcześniej mylące błędy w innych
miejscach: niedziałający demon Dockera, zbyt stara wersja Node do usuwania
typów w zadaniach `.ts`, katalog bez żadnego projektu, magazyn sekretów,
który otaczające repozytorium ma właśnie zatwierdzić do Gita. Każdy z tych
problemów generuje błąd w chwili użycia, sformułowany w kategoriach operacji,
która trafiła na niego jako pierwsza — przekroczenia limitu czasu, błędu
uruchamiania procesu, błędu parsowania daleko od rzeczywistej przyczyny.

Bezpośrednie zapytanie jest tańsze niż dochodzenie przyczyny wstecz ze śladu
stosu. Dla agenta, który nie może obejrzeć maszyny, jest to jedyny sposób, aby
dowiedzieć się, co jest dostępne, zanim wybierze sposób wykonania zadania.

## Opcje {#options}

- `--deep` - Dodatkowo nawiązuje połączenie z demonem Dockera i odczytuje
  bieżący kontekst Kubernetes. Domyślnie pomijane, ponieważ obie operacje mogą
  się zawiesić przy błędnej konfiguracji, podczas gdy znalezienie pliku
  binarnego i zapytanie o jego wersję nie grozi zawieszeniem.
- `-o, --output <format>` - `text` (domyślnie), `json`, `yaml`, `csv`

## Przykłady {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Dane wyjściowe {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

Każde sprawdzenie ma **stabilny identyfikator** — `runtime.node`, `tool.docker`,
`project`, `secrets` — na którym powinien polegać skrypt. Nazwy opisowe są
przeznaczone dla ludzi i mogą ulegać zmianom.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

Raport stanowi właściwą odpowiedź, dlatego trafia na stdout; podsumowanie
końcowe trafia na stderr wraz z resztą komunikatów pomocniczych.

Nic w tym raporcie nie wymienia nazwy sekretu ani go nie wypisuje. Diagnostyka,
którą trzeba redagować przed wklejeniem do zgłoszenia błędu, nie jest dobrą
diagnostyką.

## Kody wyjścia {#exit-codes}

- `0` - Żadne sprawdzenie nie zakończyło się niepowodzeniem. Ostrzeżenia nie
  powodują błędu: opisują brakujący element, który nie zawsze jest potrzebny,
  więc brak `kubectl` nie zablokuje `xec doctor && ./deploy.sh` na maszynie
  bez klastrów.
- `1` - Co najmniej jedno sprawdzenie zakończyło się niepowodzeniem.

## Powiązane polecenia {#related-commands}

- [new](new.md) - Tworzy projekt, którego brak zgłasza `doctor`
- [secrets](secrets.md) - Magazyn, którego wykluczenie z Gita weryfikuje `doctor`
