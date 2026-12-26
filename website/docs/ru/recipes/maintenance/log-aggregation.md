---
title: "Агрегация логов"
description: "Просмотр и сопоставление логов через настроенные цели Xec"
slug: "/ru/docs/recipes/maintenance/log-aggregation"
locale: "ru"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Агрегация логов {#log-aggregation}

## Задача {#problem}

Инцидент может затрагивать локальные файлы, SSH-хосты, Docker-контейнеры и поды Kubernetes. Операторам нужен явный выбор источников и корректные временные метки без пересборки системы логирования приложения внутри скрипта развёртывания.

## Решение {#solution}

Используйте команду `logs` в Xec для инспекции. Надёжную доставку, хранение и оповещения обеспечивают отдельно настроенные коллектор и сервис хранения. Просмотр потока логов не доказывает, что каждая запись дошла до долговечного хранилища.

## Быстрый пример {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Полные рецепты агрегации логов {#complete-log-aggregation-recipes}

### Конфигурация {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Подготовьте учётные данные целей и права на чтение отдельно. Команды получения логов Docker и Kubernetes выполняются на контроллере, где установлен соответствующий клиент; они не запускаются внутри целевого контейнера.

### Агрегация логов из нескольких источников {#multi-source-log-aggregation}

Для ограниченного по объёму просмотра инцидента используйте шаблон цели в кавычках:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

Агрегация упорядочивает распознанные временные метки; она не имитирует синхронизацию часов. Строки без распознанной временной метки остаются привязанными к своему источнику. Проверка нескольких целей сохраняет успешный вывод и завершает команду с ошибкой, если хотя бы один выбранный источник завершился сбоем. Изучите диагностику каждого источника, прежде чем заявлять о полном покрытии.

Для строгого скрипта ожидайте по одной команде на каждый объявленный источник. Сбой одной цели отклоняет выполнение команды:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Чтобы отслеживать те же источники в реальном времени, передайте управление всеми тремя CLI-процессами общему жизненному циклу выполнения:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Настройка централизованного стека логирования {#setup-centralized-logging-stack}

Храните прошедшее ревью описание развёртывания в самом приложении. Зафиксируйте образы коллектора и хранилища, ограничьте адреса прослушивания, настройте аутентификацию и определите проверки работоспособности и постоянные тома там же. Xec запускает и проверяет это описание:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` проверяет объявленные проверки работоспособности контейнеров. Только собственная проба доставки приложения способна подтвердить сквозной приём логов; Xec не генерирует неявно никакой конфигурации ELK или Loki.

### Анализ логов и оповещения {#log-analysis-and-alerting}

Для уже сохранённого файла NDJSON приложения валидируйте каждую запись перед подсчётом. Этот пример выводит только счётчики; он не пересылает потенциально конфиденциальные сообщения логов в другой сервис.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Пороги оповещений, учётные данные уведомлений и дедупликация относятся к системе мониторинга. Некорректно сформированный файл приводит к ошибке этого анализа вместо того, чтобы незаметно занижать наблюдаемое число ошибок.

## Примеры использования {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Лучшие практики {#best-practices}

- Используйте структурированные записи приложения с источником, временной меткой и идентификатором корреляции.
- Различайте время события и время приёма лога и фиксируйте погрешность часов.
- Храните политики ретенции и редактирования данных в коллекторе/хранилище, а не в разовых скриптах очистки оболочки.
- Проверяйте доставку с помощью уникальной пробы перед приёмкой развёртывания системы логирования.
- Ограничивайте запросы по инцидентам и доступ на чтение логов.

## Устранение неполадок {#troubleshooting}

### Большой объём логов {#high-log-volume}

Проверьте обратное давление (backpressure) коллектора, задержку приёма и использование диска. Изменяйте уровень логирования приложения через поддерживаемую им конфигурацию. Не сжимайте и не удаляйте файлы, которые всё ещё открыты работающим пишущим процессом.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Отсутствующие логи {#missing-logs}

Сначала проверьте один именованный источник, затем коллектор и, наконец, запрос к хранилищу. Сбойный источник, невалидная временная метка и пустой успешный запрос — это разные наблюдения. Сохраняйте это различие в отчётах об инцидентах.

## Связанные темы {#related-topics}

- [Проверки работоспособности](health-checks.md)
- [Резервное копирование и восстановление](backup-restore.md)
- [Интеграция с GitHub Actions](../integration/github-actions.md)
