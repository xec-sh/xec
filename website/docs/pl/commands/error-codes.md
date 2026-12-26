---
title: "Kody błędów"
description: "Kody pozwalające zidentyfikować przyczynę błędu"
slug: "/pl/docs/commands/error-codes"
locale: "pl"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Kody błędów {#error-codes}

Każdy błąd zawiera pole `code`. To właśnie do niego powinien dopasowywać się skrypt lub agent: komunikat jest pisany z myślą o człowieku i może zostać przeredagowany; kod stanowi gwarancję.

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

Dokument błędu trafia na **stderr**, a stdout pozostaje puste w przypadku błędu, dzięki czemu wywołujący przekierowujący stdout do pliku nigdy nie znajdzie w nim połowy komunikatu diagnostycznego.

## Dlaczego słowa, a nie liczby {#why-words-and-not-numbers}

`XE0417` wymagałoby otwarcia tej strony w drugim oknie, aby cokolwiek znaczyło. `CONNECTION_FAILED` tego nie wymaga. Kody czyta się znacznie częściej, niż wyszukuje w tabeli, a zmiana czytelnych kodów na liczby zepsułaby każde dopasowanie napisane już pod ich kątem, nie dając nic w zamian.

Systemowe numery błędów — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` — są przekazywane bez zmian zamiast tłumaczenia. Stanowią już słownictwo znane każdemu operatorowi i każdemu językowi.

## Kody {#the-codes}

| Kod | Znaczenie |
|---|---|
| `USER_ERROR` | Polecenie zostało poproszone o wykonanie czegoś, czego nie potrafi; całą historię zawiera komunikat. |
| `VALIDATION_ERROR` | Opcja lub argument nie miały kształtu akceptowanego przez polecenie. |
| `CONFIG_ERROR` | Konfiguracji projektu brakuje, jest nieczytelna lub opisuje coś niemożliwego. |
| `RESOURCE_NOT_FOUND` | Nazwany cel, zadanie lub plik nie istnieje. |
| `COMMAND_FAILED` | Polecenie zostało uruchomione na celu i zakończyło się niezerowym kodem wyjścia. |
| `TIMEOUT_ERROR` | Polecenie nadal działało po upływie wyznaczonego czasu. |
| `MAX_BUFFER_EXCEEDED` | Polecenie wygenerowało więcej wyjścia, niż pozwala bufor; zamiast tego użyj strumieniowania. |
| `OPERATION_FAILED` | Operacja wykonywana przez samo narzędzie — kopiowanie, transfer — nie została ukończona. |
| `CONNECTION_FAILED` | Nie udało się osiągnąć celu lub cel odrzucił połączenie. |
| `ADAPTER_ERROR` | Adapter dla tego rodzaju celu nie mógł zrealizować żądania. |
| `DOCKER_ERROR` | Docker odrzucił operację lub demon jest nieosiągalny. |
| `KUBERNETES_ERROR` | Klaster odrzucił operację lub kubectl nie mógł się z nim połączyć. |
| `NETWORK_ERROR` | Operacja sieciowa nie powiodła się z powodu, którego adapter nie zdołał sklasyfikować. |
| `CONTEXT_ERROR` | Cel wskazuje kontekst klastra lub plik kubeconfig, który nie istnieje. |
| `TASK_ERROR` | Skonfigurowane zadanie nie powiodło się lub jest zdefiniowane w sposób uniemożliwiający uruchomienie. |
| `RECIPE_ERROR` | Przepis nie powiódł się lub jest zdefiniowany w sposób uniemożliwiający uruchomienie. |
| `MODULE_ERROR` | Nie udało się załadować skryptu lub modułu. |
| `FILESYSTEM_ERROR` | Operacja na pliku nie powiodła się z powodu bez bardziej szczegółowego kodu. |
| `SECRET_NOT_FOUND` | Pod tą nazwą nie zapisano żadnego sekretu. |
| `GET_ERROR` | Sekret istnieje, ale nie udało się go odczytać z magazynu. |
| `SET_ERROR` | Nie udało się zapisać sekretu do magazynu. |
| `DELETE_ERROR` | Nie udało się usunąć sekretu z magazynu. |
| `LIST_ERROR` | Nie udało się wylistować zawartości magazynu. |
| `DECRYPTION_FAILED` | Rekord został znaleziony, ale nie udało się go odszyfrować; hasło główne lub maszyna są inne. |
| `STORAGE_ACCESS_ERROR` | Nie można odczytać ani zapisać katalogu magazynu sekretów. |
| `GIT_OPERATION_FAILED` | Dostawca sekretów git nie mógł ukończyć operacji git. |
| `TEAM_MEMBER_NOT_FOUND` | Pod tą nazwą nie zarejestrowano żadnego członka zespołu. |
| `UNKNOWN_ERROR` | Błąd nie został rozpoznany; komunikat oraz — z flagą --verbose — ślad stosu to wszystko, co jest dostępne. |
## Kody wyjścia {#exit-codes}

Kod identyfikuje, *co* zawiodło; status wyjścia informuje jedynie, czy coś zawiodło. Są rozdzielone celowo — powłoka może reagować na jedno, a program na drugie.

- `0`: powodzenie.
- Prawidłowy niezerowy status wyjścia polecenia potomnego jest zachowywany, gdy operacja ujawnia ten błąd, w tym dla wykonania `on`/`in` na pojedynczym celu.
- Typowane błędy Ops mapują się na wartości `2`–`9`; błędy systemowe systemu plików mapują się na `10`–`13`.
- `130` / `143`: anulowanie przez `SIGINT` / `SIGTERM` po wykonaniu czyszczenia.
- `1`: błąd niesklasyfikowany w inny sposób.

Zobacz [pełne mapowanie](cli-reference.md#exit-codes). Identyfikatory błędów i kody wyjścia procesu to osobne kontrakty; na przykład `KUBERNETES_ERROR` nie jest sam w sobie statusem liczbowym.

## Dodawanie kodu {#adding-a-code}

Kod jest zobowiązaniem, dlatego lista jest przypięta: `error-codes.test.ts` kończy się niepowodzeniem, jeśli jeden kod zostanie usunięty, jeśli dwa kody opisują tę samą koncepcję lub jeśli źródło emituje kod nieopisany w katalogu. Kod, który wywołujący może zobaczyć, to kod, do którego może dopasowywać logikę.
