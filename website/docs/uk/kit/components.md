---
title: "Компоненти"
description: "Вивід журналів, нотатки, рамки, індикатори завантаження, смуги прогресу та виконавці завдань"
slug: "/uk/docs/kit/components"
locale: "uk"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Компоненти {#components}

Компоненти виводу дотримуються естетики інтерактивних запитів: напрямна лінія зліва, тематичні символи, Unicode із резервним ASCII-варіантом.

## log {#log}

Однорядковий вивід із рівнями важливості.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Кожен рівень бере свій символ із теми (ролі `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Відкриття та закриття потоку запитів:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Блоки повідомлень із рамкою. Обидва приймають `(message, title?, opts?)`:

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

Об'єкт результату: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` для оновлення тексту під час виконання, `clear()` та `isCancelled`.

Параметри:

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

`enabled: false` вимикає відмальовування, таймери, введення та слухачів процесу, зберігаючи при цьому методи індикатора. Використовуйте це для тихих команд і команд із машиночитаним виводом.

Користувацькі анімації передають `frames: string[]` і `delay: number` безпосередньо. Вивід у конвеєр (pipe) та CI використовує режим дописування прогресу з періодичним сигналом активності (heartbeat). `accessible: true` також вибирає звичайний дописуваний текст для термінала. Передайте `input`, `output` і `signal`, щоб пов'язати індикатор із його операцією-власником. `stop` повідомляє про успіх, `error` — про збій, а `cancel` — про скасування. Кожне завершення відновлює стан термінала та прибирає своїх слухачів.

## progress {#progress}

Смуга прогресу з життєвим циклом індикатора завантаження плюс `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Запуск списку функцій, кожної за власним індикатором завантаження:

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

Живий блок журналу під заголовком, який згортається після завершення завдання — вивід показується під час виконання, а підсумок зберігається після завершення:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

У CI, конвеєрі або режимі доступності кожне повідомлення виводиться негайно, а завершення додає підсумковий результат один раз. `limit` обмежує розмір живого вікна перегляду в терміналі. `retainLog` зберігає старіші рядки вікна перегляду для фінального звіту в терміналі.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Сирі фрагменти об'єднуються в межах своєї групи. Керуючі команди термінала в заголовках і даних видаляються, тоді як стилізація відображення зберігається. Доступний вивід також прибирає стилізацію.

## stream {#stream}

Записуйте асинхронний ітерований об'єкт (async iterable) у термінал у стилі запитів Kit — зручно для пропускання виводу процесу через оформлення бібліотеки:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` і `error` приймають ті самі параметри виводу, напрямної лінії, відступів і доступності, що й `log`. Кожен фрагмент є текстом, тому додавайте символи нового рядка там, де потрібен перехід на новий рядок. Вивід також переноситься за шириною призначення, зберігаючи графеми Unicode і стилізацію, розірвану між фрагментами.

Повернутий проміс очікує завершення записів у призначення та відхиляється в разі помилок джерела чи призначення. Ранній вихід закриває ітератор джерела. Скасування перевіряється між вхідними фрагментами, тому передавайте той самий `AbortSignal` виробникам даних, які можуть очікувати на введення-виведення. Вміст керуючих рядків відкидається інкрементально з обмеженим використанням пам'яті.

## Див. також {#see-also}

- [Запити](./prompts.md)
- [Таблиці](./table.md)
- [Кольори та теми](./theming.md)
