---
title: "Бібліотека Kit"
description: "Термінальні підказки, спінери, таблиці та кольори для CLI-застосунків"
slug: "/uk/docs/kit"
locale: "uk"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Бібліотека Kit {#kit-library}

`@xec-sh/kit` забезпечує термінальний інтерфейс користувача для CLI Xec і працює як
самостійна бібліотека для інтерактивних запитів, спінерів, індикаторів прогресу, таблиць і
кольорів. Вона підтримує Node.js 20+ та Bun 1.2+. Kit 0.13 не має залежностей часу виконання.
Керування терміналом і кольори використовують власний ANSI-модуль Kit.

Налаштуйте [реєстр проєкту](../introduction/installation.md#project-installation) для npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Ядро інтерактивних запитів адаптоване з [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Повний потік запитів {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## Що де знаходиться {#what-is-where}

| Область | Експорти | Сторінка |
|------|---------|------|
| Запити введення | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Запити](./prompts.md) |
| Компоненти виводу | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Компоненти](./components.md) |
| Таблиці | `table`, `interactiveTable`, `exportToCSV` та інші експортери | [Таблиці](./table.md) |
| Кольори та тема | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Кольори та теми](./theming.md) |

## Правила проєктування {#design-rules}

- **Кожен запит можна скасувати.** Ctrl-C, Escape та перерваний сигнал повертають `CANCEL_SYMBOL`. `isCancel` звужує тип результату перед використанням. Скасована група зупиняє решту своїх запитів.
- **Одна тема, сім ролей.** Компоненти ніколи не жорстко кодують кольори — вони беруть їх із теми (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`), яку можна перестилізувати одним викликом `updateSettings`. Дивіться [Кольори та теми](./theming.md).
- **Unicode з резервним ASCII.** Символи, кадри спінера та рамки автоматично спрощуються на терміналах без підтримки Unicode.
- **Доступний вивід є спільним.** Параметри окремого виклику, глобальні налаштування та `ACCESSIBLE` вмикають режим лише додавання (append-only) для запитів та індикаторів.
- **Валідація підключається як плагін.** Запити приймають звичайну функцію або будь-який валідатор [Standard Schema](https://standardschema.dev) із синхронними або асинхронними результатами. Дивіться [Запити](./prompts.md#validation).

## Використання у скриптах Xec {#use-in-xec-scripts}

Скрипти Xec отримують Kit без встановлення — він доступний як глобальний об'єкт `kit` і через `prism` для кольорів:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Запуск галереї компонентів {#run-the-component-gallery}

Кожен приклад Kit можна запустити через Bun із кореня репозиторію без попередньої збірки пакета:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[Галерея з 21 прикладу](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) охоплює запити, валідацію, автодоповнення, таблиці, потокове виведення, теми та скасування. Приклади в робочому просторі імпортують публічну точку входу сирцевого коду; встановлені застосунки імпортують `@xec-sh/kit`. Приклади зберігають стан у пам'яті та використовують синтетичні значення; вони не розгортають інфраструктуру.

Помічник термінальних кольорів у Kit називається `prism`. Він не пов'язаний із дизайн-системою Omnitron Prism React, яка використовується для рендерингу цього сайту документації.

## Дивіться також {#see-also}

- [Запити](./prompts.md)
- [Компоненти](./components.md)
- [Таблиці](./table.md)
- [Кольори та теми](./theming.md)
