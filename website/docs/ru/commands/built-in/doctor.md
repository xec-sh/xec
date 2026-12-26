---
title: "doctor"
description: "Проверка окружения, в котором запускается xec"
slug: "/ru/docs/commands/built-in/doctor"
locale: "ru"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Формирует отчёт о машине и проекте, в котором собирается запускаться `xec`.

## Синтаксис {#synopsis}

```bash
xec doctor [options]
```

## Описание {#description}

Всё, о чём сообщает эта команда, в какой-то момент вызывало запутанный сбой в другом месте: не запущенный демон Docker, слишком старая версия Node для удаления типов (type stripping), на которое опираются `.ts`-задачи, директория без проекта, хранилище секретов, которое вот-вот попадёт в коммит окружающего репозитория. Каждая из этих проблем приводит к ошибке в момент использования, сформулированной в терминах той операции, которая столкнулась с ней первой — таймаут, сбой запуска процесса или ошибка разбора далеко от первопричины.

Спросить напрямую дешевле, чем распутывать стек вызовов в обратном порядке. Для агента, который не может посмотреть на машину, это единственный способ выяснить, что доступно, прежде чем выбирать способ выполнения задачи.

## Параметры {#options}

- `--deep` — также обратиться к демону Docker и прочитать текущий контекст Kubernetes. По умолчанию отключено, так как оба действия могут зависнуть при некорректной конфигурации, тогда как поиск бинарного файла и запрос его версии не зависают.
- `-o, --output <format>` — `text` (по умолчанию), `json`, `yaml`, `csv`

## Примеры {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Вывод {#output}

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

Каждая проверка имеет **стабильный идентификатор** — `runtime.node`, `tool.docker`, `project`, `secrets` — именно по нему следует ориентироваться скриптам. Названия предназначены для людей и могут быть переформулированы.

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

Отчёт является основным результатом, поэтому выводится в stdout; итоговая сводка отправляется в stderr вместе с остальными пояснениями.

В отчёте никогда не указываются имена и значения секретов. Диагностика, которую приходится редактировать перед тем, как приложить к issue, не является диагностикой.

## Коды завершения {#exit-codes}

- `0` — ни одна проверка не завершилась ошибкой. Предупреждения не приводят к ошибке: они описывают отсутствие компонента, который не всегда нужен, поэтому отсутствие `kubectl` не блокирует `xec doctor && ./deploy.sh` на машине без кластеров.
- `1` — хотя бы одна проверка завершилась ошибкой.

## Связанные команды {#related-commands}

- [new](new.md) — создать проект, об отсутствии которого сообщает `doctor`
- [secrets](secrets.md) — хранилище, которое `doctor` проверяет на исключение из git
