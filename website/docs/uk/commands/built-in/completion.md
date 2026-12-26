---
title: "Команда completion"
description: "Виведення скрипту автодоповнення для оболонки"
slug: "/uk/docs/commands/built-in/completion"
locale: "uk"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# Команда completion {#completion}

Автодоповнення за клавішею Tab, зокрема для імен, відомих лише вашому проєкту.

## Синтаксис {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Опис {#description}

Статичний список підкоманд — це проста й менш корисна половина автодоповнення: дванадцять імен кожен запам'ятає за тиждень. Те, що оператор справді не може тримати в пам'яті, — це хост у команді `xec on hosts.<tab>`, який міститься в конфігурації, змінюється під час її редагування і не може бути заздалегідь вшитий у згенерований скрипт.

Тому згенерований скрипт залишається мінімальним: під час кожного натискання Tab він запитує варіанти у `xec completion --complete`. Це коштує одного запуску процесу на кожне доповнення — компроміс, на який погоджуються всі сучасні CLI, адже список, зафіксований під час встановлення, застаріває, щойно ви додасте новий хост.

## Встановлення {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Що автодоповнюється {#what-it-completes}

| Після | Варіанти |
|---|---|
| `xec ` | назви команд |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | налаштовані цілі та `local` |
| `xec run ` | налаштовані завдання |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Поза межами проєкту або за наявності конфігурації, яку неможливо розібрати, автодоповнення не пропонує жодних варіантів замість повідомлення про помилку: натискання Tab, яке виводить трасування стека в командний рядок, гірше за Tab, що просто нічого не робить.

## Пов'язані команди {#related-commands}

- [config](config.md) — звідки беруться назви цілей і завдань для автодоповнення
