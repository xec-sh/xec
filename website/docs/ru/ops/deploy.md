---
sidebar_position: 2
sidebar_label: "Развёртывание"
title: "Движок развёртывания"
description: "Явные хуки развёртывания, параллелизм по целям, проверка и восстановление"
slug: "/ru/docs/ops/deploy"
locale: "ru"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Движок развёртывания {#deployment-engine}

`Deployer` координирует хуки для списка идентификаторов целей. Именно хуки выполняют развёртывание и любое переключение трафика. Одно только имя цели не выбирает SSH-подключение: `ctx.exec` выполняется локально, если его `Command` явно не указывает адаптер.

## Базовое использование {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

`deployctl` в этом примере — собственная команда развёртывания приложения. Xec отвечает за транспорт, отмену и результаты выполнения; приложение определяет, как релиз становится активным.

## Стратегии {#strategies}

| Стратегия | Планирование |
| --- | --- |
| `rolling` | Не более `maxConcurrent` целей одновременно; ограничение по умолчанию — одна. |
| `canary` | Сначала одна первая цель, её проверка, затем последовательный прокат по остальным целям. |
| `all-at-once` | Запуск всех целей одновременно. |
| `blue-green` | Такое же параллельное планирование хуков; выделение инфраструктуры и переключение трафика остаются явной ответственностью хуков. |

Поле `strategy` обязательно. При `abortOnFirstFailure` стратегия `rolling` прекращает запускать новые цели после сбоя, но дожидается всех уже выполняющихся целей. Незапущенные цели записываются со значениями `skipped: true` и `success: false`.

## Проверки работоспособности {#health-checks}

Настроенная проверка работоспособности выполняется после хука `deploy`, если её не заменяет пользовательский хук `verify`. Если заданы и URL, и команда, должны пройти обе проверки. `retries` задаёт число попыток; `interval` — задержку между неудачными попытками.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` — это доверенный исходный код локальной оболочки. Незакавыченный заполнитель `{{target}}` заменяется аргументом, экранированным для оболочки. Не окружайте этот заполнитель дополнительными кавычками оболочки. Для более сложных проверок предпочитайте `verify` и обычный шаблон `ctx.exec` или литеральный вектор аргументов.

## Хуки {#hooks}

| Хук | Когда выполняется |
| --- | --- |
| `beforeDeploy` | Перед развёртыванием на цели. |
| `deploy` | Обязательное действие развёртывания. |
| `verify` | Необязательная проверка; возврат `false` считается сбоем цели. |
| `afterDeploy` | После успешной проверки. |
| `rollback` | Явное восстановление после сбоя цели. |
| `onError` | Обработка ошибки после завершения восстановления. |

Контекст содержит `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` и `log()`. Шаблоны экранируют подставляемые данные. Строковые команды по-прежнему поддерживаются как доверенный код оболочки. Обе формы возвращают промис с базовым `ExecutionResult` и отклоняются при неожиданном ненулевом коде возврата.

Все запущенные команды `ctx.exec` дожидаются завершения (join) до окончания операции хука. Для ожидаемого ненулевого результата используйте `Command` с `throwOnNonZeroExit: false`. Параметры `env` и `cwd` в конфигурации развёртывания применяются к локальным командам хуков.

## Откат {#rollback}

Сбой цели вызывает настроенный для неё хук `rollback` только после завершения исходной операции. Восстановление получает новую ограниченную область отмены. `rolledBack: true` означает, что этот хук завершился успешно; поля `rollbackError` и `handlerError` раскрывают ошибки восстановления или обработчика ошибок.

Явный метод `deployer.rollback()` повторно разворачивает последнюю заведомо рабочую версию через хуки развёртывания. После успешного развёртывания это предыдущая успешная версия; после неудачного — последняя успешная версия. История версий хранится в памяти, и при сбое самого первого развёртывания заведомо рабочей версии для восстановления нет.

## Результат {#result}

`success` требует успешных результатов для каждой цели. `targets` сохраняет заданный порядок и включает поля ошибки, длительности и восстановления. `summary` подсчитывает общее количество целей, успешные цели, сбои и успешные хуки отката.

## Отмена {#cancellation}

`deploy(version, { signal })` и `rollback({ signal })` принимают `AbortSignal`. Команды Core наследуют отмену и дедлайн на цель (`timeout`, по умолчанию пять минут). Пользовательские хуки должны передавать `ctx.signal` во всю асинхронную работу. Операция дожидается очистки хука и завершения нативной команды; она не возвращает успех, пока те ещё выполняются.
