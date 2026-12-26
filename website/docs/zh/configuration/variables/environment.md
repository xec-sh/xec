---
title: "环境变量"
description: "在不授予隐式权限的前提下管理配置输入、子进程环境和密钥"
slug: "/zh/docs/configuration/variables/environment"
locale: "zh"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# 环境变量 {#environment-variables}

使用环境变量来接收来自工作站、CI 运行器或服务管理器的值。将操作定义、目标选择和校验保留在经过审查的项目配置中。一个变量值本身并不是执行命令的权限。

以下三个环境彼此独立：运行 Xec 的进程环境、Xec 解析后的配置环境，以及子进程或远程目标环境。设置一个配置变量并不会自动将其导出到子进程或远程主机。

:::note 版本范围
对运行时输入的字面量处理、安全的任务插值、无命令预览以及 `envMode: 'replace'` 描述的是 0.13.0 的实现。
在已发布的 Xec 0.12.0 中，请勿假设具备这些保证。在该版本上应避免将不受信任的值传入可执行配置中；在依赖这些边界之前请先升级。仅读取普通环境变量的示例不需要替换模式。
:::

## 环境变量类型 {#environment-variable-types}

### Xec 设置 {#1-xec-system-variables}

| 变量 | 用途 |
| --- | --- |
| `XEC_CONFIG` | 额外的配置文件，会合并覆盖项目配置 |
| `XEC_PROFILE` | 调用方未显式指定时所选用的配置文件（profile） |
| `XEC_HOME_DIR` | 全局配置目录；默认为 `~/.xec` |
| `XEC_COMMANDS_PATH` | 额外的项目命令目录 |
| `XEC_DEBUG` | 启用诊断输出；正常运行时请取消设置 |
| `NO_COLOR` | 请求无颜色的终端输出 |

在开发分支中，命令路径使用所在平台的路径列表分隔符：POSIX 上为 `:`，Windows 上为 `;`。Xec 0.12.0 统一按 `:` 拆分该设置，这不适用于包含 Windows 盘符的路径。命令目录包含可执行代码；请仅添加受信任的目录。`XEC_NO_INTERACTIVE` 仅由脚手架功能使用；它**并不**是保证所有命令都不会弹出交互提示的通用开关。请使用各命令显式的非交互选项和文档化的 CI 行为。

### 配置变量 {#2-configuration-variables}

使用 `XEC_VARS_` 传入配置数据。每个下划线都会成为路径分隔符，且值保持字符串类型：

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

这会覆盖 `vars.database.host`，而不是 `vars.database_host`。对于名称中包含下划线的键，请在 YAML 中声明该键，并使用 `${env.NAME}` 引用普通环境变量。请勿将任意 `XEC_` 名称用于应用程序设置。加载器会将带前缀的名称映射到配置路径；不受支持的路径可能导致校验失败。开发版本还会拒绝通过环境变量覆盖来定义 `tasks` 或 `profiles`。

### 密钥 {#3-secret-variables}

`env` 密钥提供程序默认读取 `SECRET_` 前缀的变量。例如，`${secrets.api-key}` 会读取 `SECRET_API_KEY`：键名会转为大写，点号和连字符会转为下划线。请通过 Xec 进程的环境提供该值，而不是通过已提交的文件或命令行参数。请参阅[密钥管理](#secret-management)。

### 应用变量 {#4-user-environment-variables}

诸如 `APP_API_URL`、`NODE_ENV` 和 `PATH` 等名称属于应用程序或宿主机。Xec 在配置中通过 `${env.NAME}` 读取它们，或在本地脚本中通过 `process.env.NAME` 读取。请使用应用前缀，而不是保留的 `XEC_` 前缀。除非操作明确需要不同的值，否则请保留 `HOME` 和 `PATH` 等宿主机变量。

## 使用环境变量 {#using-environment-variables}

### 配置值 {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

未设置且没有默认值的值会报错。空字符串属于已提供的值，不会触发默认值。开发版插值器同时接受 `${env.NAME:default}` 和 `${env.NAME:-default}`，二者均采用相同的**仅未设置时生效**语义；这与 shell 的“空或未设置”`:-` 运算符不同。

在开发版本中，环境变量值、任务参数、密钥结果和命令输出都会保持字面量，即使其文本包含 `${cmd:...}` 也是如此。经过审查的配置模板可以引用其他变量；运行时数据则无法递归变成可执行的模板文本。但这并不会使配置文件成为沙盒：人工编写的 `${cmd:...}` 表达式属于可执行代码，需要[配置信任](../../commands/built-in/config.md)。

### 命令任务 {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

运行 `pnpm exec xec run show-mode`。任务的 `env` 用于提供子进程环境变量；它不会替换本地继承的环境。对于多步骤任务，步骤中的值会覆盖任务中的值，而显式的执行选项会覆盖这两者。目标默认值会在任务和执行选项之前应用。远程目标接收的是其声明的值；请勿假设本地完整环境都会被转发过去。

对于插值后的命令参数，应由 Xec 负责转义。在开发版本中，`${params.name}` 被视为数据，包括在普通的 POSIX/PowerShell 引号词内部也是如此。shell 转义符之后、注释中或存在歧义的嵌套 shell 程序中的引用会被拒绝；参数数组不能出现在引号内部。尽可能优先使用不带引号的插值和显式 argv。切勿用不受信任的字符串拼接 shell 命令文本。

### 脚本 {#in-scripts}

任务的 `script` 是一个文件路径，而不是内联 JavaScript 代码体。此脚本会检查变量是否存在而不打印凭据：

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

运行 `pnpm exec xec run ./verify-environment.ts`。脚本在 Xec 进程中本地执行。任务或目标的默认环境会应用于其 `$target` 命令引擎；它们不会重写 `process.env`、将脚本迁移到远程机器上执行，或隔离其模块导入。若需要独立拥有的子进程，请使用命令任务。

## 环境变量优先级 {#environment-variable-precedence}

配置来源按优先级从低到高依次合并：

1. 内置默认值。
2. `XEC_HOME_DIR` 中的全局配置（通常为 `~/.xec`）。
3. 项目配置。
4. `XEC_CONFIG` 指定的文件。
5. 带前缀的环境变量覆盖，例如 `XEC_VARS_PORT`。
6. 活动 profile 的变量与目标覆盖。

因此，profile 中的值可以覆盖 `XEC_VARS_PORT`。这是配置优先级，与子进程环境合并是两回事。对于非密钥值，可以使用 `pnpm exec xec config get vars.port` 检查结果；切勿将包含凭据的已解析配置转储到 CI 日志中。

## 设置环境变量 {#setting-environment-variables}

### 当前调用或 shell {#shell-export}

在 POSIX shell 中，在单次调用前添加前缀：

```bash
APP_MODE=development pnpm exec xec run show-mode
```

在 PowerShell 中，在调用同一命令之前设置进程环境变量：

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

这些示例假设存在上文中的 `show-mode` 任务。它们不会创建持久的宿主机设置，也不会部署应用程序。

### `.env` 文件 {#env-files}

Xec 不会自动加载 `.env` 文件，而且 `dotenv` 也不是已实现的密钥提供程序。在启动 Xec 之前，请使用 CI 或服务管理器的环境注入功能，或显式的受信任环境文件加载器。Shell 的 `source` 会将文件作为代码执行，它不是安全的 dotenv 解析器。请避免使用 `export $(cat .env | xargs)`，因为它会丢失引号并可能暴露变量值。将真实的 `.env` 文件保留在版本控制之外；`.env.example` 应只包含变量名和无害的默认值。

### CI 作业 {#cicd-systems}

通过 CI 系统的受保护环境提供密钥，并将作用域限制在需要它们的步骤内。在执行 `pnpm exec xec run <task>` 之前安装锁定的项目依赖。审查哪些工作流修订版和不受信任的外部贡献可以访问这些值。Xec 不会配置 CI 权限、下发密钥，也不会仅仅因为它是任务就让重复部署变得安全。

### GitHub Actions {#github-actions}

在作业或步骤的 `env` 映射中设置非密钥输入，并从仓库或环境 secret 存储中注入凭据。独立于 Xec 之外限制部署环境和权限。代码检出、依赖安装和显式的 `run` 步骤都是必需的；仅有 `env` 块并不构成完整的工作流。

### GitLab CI {#gitlab-ci}

使用受保护的 CI 变量，并将其作用域限制在目标环境和作业内。屏蔽日志并不能阻止作业读取其环境；在提供凭据之前，请审查作业代码和运行器的可信度。

### Jenkins {#jenkins}

在相关的流水线阶段内绑定凭据。在该阶段调用相同的锁定 Xec 项目命令；切勿将凭据值写入 shell 命令字符串，或持久化到生成的项目配置中。

## 通过环境变量选择 Profile {#profile-selection-via-environment}

### 会话默认值 {#default-profile}

`XEC_PROFILE` 为加载项目配置的命令选择已声明的 profile。仅仅设置它并不会影响独立脚本。请使用显式的环境变量或经过审查的 CI 作业，而不是根据用户名、分支名称或 `CI` 变量是否存在来猜测生产 profile。

### 单次调用 {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

这假设已存在名为 `staging` 的 profile。API 调用方显式传入的 profile 优先级高于 `XEC_PROFILE`。有关声明与继承，请参阅 [profiles](../profiles/overview.md)。

### 在自动化中显式选择 {#dynamic-profile-selection}

CI 作业可以从其声明的环境输入中选择经过审查的 profile。在调用 Xec 之前验证该选择并拒绝未知值；不要将生产环境用作未识别分支或用户的回退选项。

## 密钥管理 {#secret-management}

### 环境变量提供程序 {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

加载此配置前请先提供 `SECRET_API_KEY`。提供程序中的空值会被视为缺失；切勿使用空密钥作为哨兵值。目前已实现的提供程序为 `local`、`env` 和 `git`；Vault、AWS Secrets Manager、1Password 和 dotenv 尚未实现。密钥查找还带有 `SECRET_` 环境变量回退；自定义提供程序前缀并不是隔离边界。

提供程序对 `env` 的写入仅影响当前进程。它们不会跨调用持久化，也不会更新 CI 密钥存储。除非消费方确实需要解析后的值，否则不要将密钥放入 `vars` 中，并且绝不要打印整个解析结果。

## 调试环境变量 {#debugging-environment-variables}

### 追踪非密钥输入 {#trace-variable-resolution}

沿着宿主机环境、配置引用和子进程 `env` 赋值的链路追踪指定输入。在每个边界检查变量是否存在，而不是打印全部环境或配置值。[优先级列表](#environment-variable-precedence)说明了哪个编写的 profile 可以覆盖它。

### 测试覆盖效果 {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

使用无害的值以及项目预期的 profile。这仅验证配置解析结果，并不验证应用程序是否接受该端口或远程进程是否收到了它。

## 常见模式 {#common-patterns}

### 开发环境 {#development-environment}

将本地 API 地址和模式保留在开发 profile 或非密钥默认值中。显式要求凭据。避免在可能被复制到共享环境中的示例里笼统地使用 `DEBUG=*`。

### 生产环境 {#production-environment}

由服务管理器或受保护的 CI 环境提供运行时密钥。显式选择部署目标和 profile。不要将包含凭据的已解析配置保存为可复用的发布产物。

### Docker {#docker-environment}

通过 Docker 目标或其所属的部署配置声明容器环境。不要将密钥烘焙进 Dockerfile 的 `ENV` 指令或镜像层中。本地 `process.env` 并不是容器的环境。

### Kubernetes {#kubernetes-environment}

使用工作负载经过审查的环境变量/Secret 引用和 Kubernetes 访问控制。向 `kubectl exec` 命令传递值并不会更新 Deployment 或轮换其 Pod。Xec 不会隐式提供这些生命周期效果。

## 安全最佳实践 {#security-best-practices}

### 将凭据排除在源码之外 {#1-never-commit-secrets}

将凭据、真实环境文件和已解析配置排除在 Git 之外。提交之后再将其加入忽略规则并不会抹除 Git 历史记录；请通过凭据所属方轮换已暴露的凭据。使用[密钥提供程序](#secret-management)来提供数据，而无需将其嵌入命令文本。

### 选择密钥所属方 {#2-use-secret-management}

使用拥有该凭据的提供程序，并将访问范围限定在操作所需范围内。环境变量只是值的传输通道，并非加密存储或持久化的密钥管理服务。

### 在产生副作用前进行校验 {#3-validate-required-variables}

在开始变更操作前，检查必需的变量名、值格式和所选目标。任务依赖项或显式脚本检查可以承担这项校验；目前没有 `hooks.before` 任务契约。试运行（dry-run）只是预览，既不能作为跳过校验的理由，也不能证明部署一定会成功。

### 限制输出内容 {#4-sanitize-output}

报告缺失的变量名，而不是它们的值。诊断脱敏只是兜底机制，并不能保证识别出所有特定于应用的密钥。原始 API 的 stdout/stderr 会按设计提供给调用方；在发布到日志或报告之前，请对其执行脱敏处理。

### 限制子进程输入 {#5-use-minimal-exposure}

`env` 映射通常会与继承的本地变量**合并**。它不是白名单。开发版 Core 支持显式的本地 `envMode: 'replace'`，Pipeline 和发布操作也会转发该选项。该模式仅传递提供的映射（必要时需显式包含 `PATH`）；省略映射则表示空环境。远程适配器会在执行前拒绝替换模式。请参阅 [Pipeline 环境](../../ops/pipeline.md)和[发布输入](../../ops/release.md)。

替换模式限制的是进程输入；它不会对文件系统、网络或内核访问进行沙盒隔离。YAML 任务的 `env` 不会启用该模式。请为操作选择恰当的执行 API 以及最小权限的进程/容器身份。

## 故障排查 {#troubleshooting}

### 缺失值 {#variable-not-found}

检查变量是否存在，同时避免暴露值：

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

如果配置加载失败，请确认变量已导出到 Xec 进程且大小写匹配。父级 shell 文件或远程服务中的值不会自动在本地可用。仅检查已知的非密钥配置键。

### 非预期的优先级 {#variable-not-overriding}

检查上文所述的活动 profile 与配置来源顺序。`XEC_VARS_APP_NAME` 表示 `vars.app.name`，而非 `vars.app_name`。环境变量覆盖的值均为字符串；请在所属边界处校验或强制转换数值型与布尔型的应用输入。诊断完成后取消设置 `XEC_DEBUG`，并在分享任何调试日志前先行审查。

### 特殊字符 {#special-characters}

在启动 Xec 之前，根据宿主机 shell 的规则对值进行引号包裹。例如，POSIX 单引号会按字面量保留 `$`、反引号和空格：

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Xec 插值与 shell 解析处于不同阶段。应避免对运行时数据进行二次 shell 解析；请通过 Core 使用模板参数或显式 argv。

## 特定平台说明 {#platform-specific-notes}

### Linux 和 macOS {#linuxmacos}

export 会影响当前 shell 及其子孙进程。服务管理器使用的环境可能与交互式 shell 不同。请勿假设编辑 shell 启动文件会更新已经在运行中的服务。

### Windows {#windows}

PowerShell 的 `$env:NAME` 和 CMD 的 `set NAME=value` 会影响当前进程树。持久化的用户/机器设置会影响未来的进程，而不会影响正在运行的 Xec 实例。使用开发版 CLI 时，命令目录列表请使用 `;` 分隔。

### WSL {#wsl}

Windows 和 WSL 进程具有不同的环境变量和路径约定。仅转发你需要的命名变量；不要共享整个包含密钥的环境，也不要混用 Windows 和 Linux 的命令路径。

## 可维护的配置 {#best-practices}

### 记录必需的变量名 {#1-document-required-variables}

对于每个输入，记录其所属方、预期格式、是否必需以及是否可以出现在日志中。README 中的列表只是文档，而不是可执行的校验；任务或应用程序本身必须执行检查。

### 提供无害示例 {#2-provide-example-configuration}

`.env.example` 可以列出非密钥的本地默认值和必需凭据的空占位符。应说明所选运行时如何加载它；Xec 不会仅仅因为文件使用了该名称就隐式加载。

### 保持命名空间清晰 {#4-use-consistent-naming}

将 `XEC_` 保留给 Xec 设置和覆盖项。普通值请使用稳定的应用前缀，凭据则使用已配置的密钥提供程序前缀。

### 有条理地分组配置 {#5-group-related-variables}

对相关设置使用嵌套的 `vars` 对象并一起进行校验。请记住 `XEC_VARS_DATABASE_HOST` 指向的是嵌套路径；在该覆盖语法中，下划线是分隔符，而非字面字符。

## 另请参阅 {#see-also}

- [变量](./overview.md)：引用与插值。
- [Profiles](../profiles/overview.md)：经过审查的特定环境配置。
- [配置命令](../../commands/built-in/config.md)：检查与信任。
- [任务](../tasks/overview.md)：可执行操作与依赖关系。
