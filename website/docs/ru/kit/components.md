---
title: "Компоненты"
description: "Вывод журналов, заметки, рамки, спиннеры, индикаторы прогресса и исполнители задач"
slug: "/ru/docs/kit/components"
locale: "ru"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Компоненты {#components}

Компоненты вывода разделяют общую эстетику запросов: направляющая линия слева, тематические символы и Unicode с резервным вариантом в ASCII.

## log {#log}

Однострочный вывод с уровнями важности.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Каждый уровень рисует свой символ из темы (роли `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Открывают и закрывают сценарий интерактивного запроса:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Блоки сообщений в рамке. Оба принимают `(message, title?, opts?)`:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

Возвращаемый объект: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` для обновления текста во время работы, `clear()` и `isCancelled`.

Опции:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` отключает отрисовку, таймеры, обработчики ввода и процесса, сохраняя при этом методы индикатора. Используйте этот параметр для тихих команд и команд с машиночитаемым выводом.

Для пользовательских анимаций передавайте `frames: string[]` и `delay: number` напрямую. Вывод в конвейер (pipe) и CI использует режим дописывания в конец с периодическим сигналом активности (heartbeat). `accessible: true` также выбирает обычный дописываемый текст для терминала. Передавайте `input`, `output` и `signal`, чтобы связать индикатор с владеющей операцией. `stop` сообщает об успехе, `error` — о сбое, а `cancel` — об отмене. Каждое завершение восстанавливает состояние терминала и удаляет свои обработчики.

## progress {#progress}

Индикатор выполнения с жизненным циклом спиннера и дополнительным методом `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Выполнение списка функций, каждая из которых сопровождается собственным спиннером:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Блок живого журнала под заголовком, который сворачивается после завершения задачи: вывод отображается во время работы, а по окончании сохраняется сводка:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

В CI, конвейере (pipe) или режиме доступности каждое сообщение выводится немедленно, а завершение добавляет свой результат один раз. `limit` ограничивает размер живой области просмотра в терминале. `retainLog` сохраняет более старые строки области просмотра для итогового отчёта в терминале.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Необработанные фрагменты объединяются внутри своей группы. Терминальные управляющие команды в заголовках и данных удаляются, тогда как стилевое оформление отображения сохраняется. Вывод в режиме доступности также очищает и стили.

## stream {#stream}

Запись асинхронного итератора в терминал в виде вывода, оформленного в стиле запросов — удобно для пропускания вывода процесса через визуальный стиль Kit:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` и `error` принимают те же параметры вывода, направляющей линии, отступов и доступности, что и `log`. Каждый фрагмент является текстом, поэтому включайте символы перевода строки там, где нужен перенос. Вывод также переносится по ширине целевого потока с сохранением графем Unicode и стилей, разорванных между фрагментами.

Возвращаемый промис ожидает записи в целевой поток и отклоняется при ошибках источника или получателя. Досрочный выход закрывает итератор источника. Отмена проверяется между входными фрагментами, поэтому передавайте тот же `AbortSignal` производителям, которые могут ожидать ввода-вывода. Полезная нагрузка управляющих последовательностей отбрасывается инкрементально с ограниченным потреблением памяти.

## Смотрите также {#see-also}

- [Запросы](./prompts.md)
- [Таблицы](./table.md)
- [Цвета и темизация](./theming.md)
