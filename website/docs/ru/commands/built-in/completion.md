---
title: "completion"
description: "Вывод скрипта автодополнения для оболочки"
slug: "/ru/docs/commands/built-in/completion"
locale: "ru"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Автодополнение по клавише Tab, включая имена, известные только вашему проекту.

## Синтаксис {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Описание {#description}

Статический список подкоманд — это простая и менее полезная половина
автодополнения: двенадцать имён любой запомнит за неделю. На самом деле
оператор не может удержать в голове имя хоста в `xec on hosts.<tab>`, которое
хранится в конфигурации, меняется при её редактировании и не может быть
зашито в сгенерированный скрипт.

Поэтому генерируемый скрипт предельно прост: при каждом нажатии Tab он
запрашивает варианты у `xec completion --complete`. Это стоит запуска одного
процесса на каждое автодополнение — компромисс, на который пошли все
современные CLI, поскольку список, зашитый при установке, устаревает при
первом же добавлении хоста.

## Установка {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Что автодополняется {#what-it-completes}

| После | Варианты |
|---|---|
| `xec ` | имена команд |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | настроенные цели и `local` |
| `xec run ` | настроенные задачи |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Вне проекта или при наличии синтаксической ошибки в конфигурации
автодополнение не предлагает вариантов вместо вывода сообщения об ошибке:
нажатие Tab, выводящее стектрейс прямо в командную строку, гораздо хуже
отсутствия реакции.

## Связанные команды {#related-commands}

- [config](config.md) — источник имён целей и задач для автодополнения
