---
title: "doctor"
description: "Перевірка середовища, в якому запускається xec"
slug: "/uk/docs/commands/built-in/doctor"
locale: "uk"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Формує звіт про машину та проєкт, у яких запускається xec.

## Синтаксис {#synopsis}

```bash
xec doctor [options]
```

## Опис {#description}

Усе, про що звітує ця команда, вже ставало причиною заплутаних збоїв деінде: не запущений демон docker, занадто стара версія Node для вирізання типів, на яку покладаються `.ts`-завдання, каталог без проєкту або сховище секретів, яке репозиторій ось-ось зафіксує у коміті. Кожна з цих ситуацій викликає помилку вже в момент використання, сформульовану в термінах операції, що наштовхнулася на неї першою, — таймаут, помилка запуску процесу, помилка синтаксичного аналізу далеко від першопричини.

Запитати напряму дешевше, ніж розкручувати стек викликів у зворотному напрямку. Для агента, який не може оглянути машину візуально, це єдиний спосіб з'ясувати, що доступно, перш ніж обирати спосіб виконання дії.

## Параметри {#options}

- `--deep` — додатково звертається до демона docker і зчитує поточний контекст Kubernetes. Не виконується за замовчуванням, оскільки обидві операції можуть зависнути за некоректної конфігурації, тоді як пошук виконуваного файлу й запит його версії — ні.
- `-o, --output <format>` — `text` (за замовчуванням), `json`, `yaml`, `csv`

## Приклади {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Вивід {#output}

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

Кожна перевірка має **стабільний ідентифікатор** — `runtime.node`, `tool.docker`, `project`, `secrets` — саме на нього слід орієнтуватися в скриптах. Людиночитні назви можуть змінюватися.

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

Звіт є результатом роботи, тому він виводиться в stdout; підсумковий рядок із кількістю перевірок іде в stderr разом із рештою супровідного виводу.

Тут ніщо не називає секретів і не виводить їхніх значень. Діагностика, яку доводиться редагувати перед публікацією в issue, — це не діагностика.

## Коди виходу {#exit-codes}

- `0` — жодна перевірка не завершилася помилкою. Попередження не призводять до збою: вони описують відсутність того, що не завжди потрібне, тож відсутній `kubectl` не заблокує `xec doctor && ./deploy.sh` на машині без кластерів.
- `1` — щонайменше одна перевірка завершилася помилкою.

## Пов'язані команди {#related-commands}

- [new](new.md) — створення проєкту, відсутність якого виявляє `doctor`
- [secrets](secrets.md) — сховище, виключення якого з git перевіряє `doctor`
