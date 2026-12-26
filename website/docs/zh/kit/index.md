---
title: "Kit 库"
description: "适用于命令行应用程序的终端提示、加载指示器、表格与颜色库"
slug: "/zh/docs/kit"
locale: "zh"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Kit 库 {#kit-library}

`@xec-sh/kit` 为 Xec 的 CLI 提供终端用户界面，同时也可作为独立库提供交互式提示、加载指示器、进度条、表格和终端着色功能。它支持 Node.js 20+ 和 Bun 1.2+。Kit 0.13 没有任何运行时依赖，终端控制与颜色均共用 Kit 自带的 ANSI 模块。

请为 npm 配置[项目镜像源](../introduction/installation.md#project-installation)。

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

提示核心逻辑改编自 [Clack](https://github.com/bombshell-dev/clack)（MIT 协议）。

## 完整的提示流程 {#a-complete-prompt-flow}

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

## 模块导航 {#what-is-where}

| 领域 | 导出项 | 页面 |
|------|---------|------|
| 输入提示 | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [提示组件](./prompts.md) |
| 输出组件 | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [输出组件](./components.md) |
| 表格 | `table`, `interactiveTable`, `exportToCSV` 及其他导出器 | [表格](./table.md) |
| 颜色与主题 | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [颜色与主题](./theming.md) |

## 设计原则 {#design-rules}

- **每个提示都可取消。** Ctrl-C、Escape 或已中止的信号都会返回 `CANCEL_SYMBOL`。使用前可通过 `isCancel` 收窄结果类型。被取消的分组会停止其后续剩余提示。
- **一套主题，七种角色。** 组件从不硬编码颜色——它们统一从主题（`accent`、`activity`、`success`、`warning`、`error`、`info`、`muted`）中取值，只需调用一次 `updateSettings` 即可重设样式。请参阅[颜色与主题](./theming.md)。
- **支持 Unicode 及 ASCII 回退。** 在不支持 Unicode 的终端上，符号、加载帧和边框会自动降级。
- **共享的无障碍输出。** 单次调用选项、全局设置以及 `ACCESSIBLE` 环境变量均可为提示和指示器启用纯追加渲染模式。
- **可插拔的校验机制。** 提示接收普通函数或任意支持同步或异步结果的 [Standard Schema](https://standardschema.dev) 校验器。请参阅[提示组件](./prompts.md#validation)。

## 在 Xec 脚本中使用 {#use-in-xec-scripts}

Xec 脚本无需安装即可直接使用 Kit——它作为全局对象 `kit` 提供，颜色工具可通过 `prism` 访问：

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## 运行组件库示例 {#run-the-component-gallery}

在仓库根目录下，无需构建包即可使用 Bun 直接运行每一个 Kit 示例：

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

包含 [21 个示例的展示库](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) 涵盖了提示、校验、自动补全、表格、流式输出、主题与取消操作。工作区示例导入公开源码入口；已安装的应用程序则导入 `@xec-sh/kit`。这些示例仅在内存中维护状态并使用合成数据，不会实际部署基础设施。

Kit 的终端颜色辅助工具名为 `prism`。它与用于渲染本文档网站的 Omnitron Prism React 设计系统相互独立。

## 另请参阅 {#see-also}

- [提示组件](./prompts.md)
- [输出组件](./components.md)
- [表格](./table.md)
- [颜色与主题](./theming.md)
