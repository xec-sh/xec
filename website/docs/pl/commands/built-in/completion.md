---
title: "completion"
description: "Wyświetl skrypt automatycznego uzupełniania dla powłoki"
slug: "/pl/docs/commands/built-in/completion"
locale: "pl"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Uzupełnianie tabulatorem (Tab), obejmujące również nazwy znane wyłącznie w Twoim projekcie.

## Składnia {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Opis {#description}

Statyczna lista podpoleceń to prostsza połowa uzupełniania i zarazem ta mniej
przydatna — dwanaście nazw każdy zapamięta w tydzień. To, czego operator
naprawdę nie jest w stanie zapamiętać, to host w `xec on hosts.<tab>`, który
znajduje się w jego konfiguracji, zmienia się po każdej edycji i nie może
znaleźć się w żadnym statycznie wygenerowanym skrypcie.

Dlatego generowany skrypt jest lekki: po każdym naciśnięciu klawisza Tab
odpytuje `xec completion --complete` o listę kandydatów. Kosztuje to jeden
proces na każde uzupełnienie, co jest kompromisem przyjętym przez wszystkie
nowoczesne narzędzia CLI — lista zaszyta na stałe podczas instalacji staje się
nieaktualna przy pierwszym dodaniu nowego hosta.

## Instalacja {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Co jest uzupełniane {#what-it-completes}

| Po | Kandydaci |
|---|---|
| `xec ` | nazwy poleceń |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | skonfigurowane cele oraz `local` |
| `xec run ` | skonfigurowane zadania |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Poza projektem lub w przypadku konfiguracji, której nie da się sparsować,
mechanizm uzupełniania nie podpowiada niczego zamiast zgłaszać błąd: klawisz
Tab wypisujący zrzut stosu w wierszu poleceń jest gorszy niż brak jakiejkolwiek
reakcji.

## Powiązane polecenia {#related-commands}

- [config](config.md) — źródło uzupełnianych nazw celów i zadań
