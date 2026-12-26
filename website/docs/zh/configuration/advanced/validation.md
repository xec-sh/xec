---
title: "配置校验"
description: "在不执行部署的情况下检查配置、理解校验结果并添加显式预检。"
slug: "/zh/docs/configuration/advanced/validation"
locale: "zh"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# 配置校验 {#configuration-validation}

在执行操作前先检查配置。请区分三个问题：文档能否被加载、其配置是否受支持，以及目标端能否执行该操作？一次成功的配置检查仅能证明它实际运行过的那些检查项通过，而不能作为部署凭证。

:::warning Xec 0.13.0 的局限性
在非严格加载器跳过格式错误的 YAML 文件后，CLI 仍可能报告默认配置有效。对于不受信任或刚编辑过的文件，切勿仅将 `xec config validate` 用作失效即拒绝（fail-closed）的准入检查。请改用下文提供的显式严格库级检查来拒绝加载失败。该局限性在 0.13.0 中依然存在；下一个版本将在所有加载模式下拒绝格式错误或不可读的配置文件，并拒绝缺失的显式指定文件（可选的自动发现路径仍可缺席）。在安装该版本之前，请使用下文的严格检查方式。
:::

## 检查内容 {#validation-levels}

| 层级 | 检查内容 | 无法确立的内容 |
| --- | --- | --- |
| 加载 | YAML 解析、来源选择、配置档解析与值插值 | 非严格调用方是否成功加载了每个预期文件 |
| 配置 | 版本语法、目标字段、任务定义、配置档继承、受支持的密钥提供方及 CLI 命令默认值 | 远程连通性或应用就绪状态 |
| 操作预检 | 由你的任务或应用显式实现的检查 | 自动回滚、精确一次（exactly-once）执行或变更目标的授权 |

校验过程可能会加载配置。配置中编写的 `${cmd:...}` 属于可执行代码，密钥提供方也可能读取外部状态。如果库级检查必须拒绝执行这些求值操作，请设置 `evaluateCommands: false`。发生拒绝意味着在该策略下无法确立对应的值。

### 模式校验 {#1-schema-validation}
校验器会检查受支持的配置字段，但不保证对 `vars` 下的每一个任意值都执行完整的 JSON Schema 校验。

### 语义校验 {#2-semantic-validation}
任务解析、配置档继承和命令默认值模式各自提供不同维度的检查。缺失运行时值或目标解析失败等问题可能要到执行阶段才会暴露。

### 运行时校验 {#3-runtime-validation}
请针对预期目标运行显式且有界的探针。配置校验本身不会执行远程就绪性测试。

## 配置结构 {#configuration-schema}

### 结构 {#schema-structure}
配置包含必填的 `version` 以及可选的 `vars`、`targets`、`tasks`、`profiles`、`scripts`、`commands` 和 `secrets`。各项受支持的契约请参阅[配置参考](../config-file.md)。

### 类型 {#type-validation}
请在 YAML 中保持数字和布尔值的原始类型。环境变量覆盖值均为字符串；请校验应用层面的类型转换，不要假定其会自动强转。

## 检查配置 {#validation-commands}

### 基本校验 {#basic-validation}

在包含已审查配置的项目中运行以下命令：

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` 用于指定文件，`--profile` 用于指定环境配置档。`tasks validate` 会检查任务定义，但不会运行任务。`config validate` 没有 `--runtime`、`--strict`、`--targets`、`--errors-only` 或 `--report` 选项。请使用 `xec config --help` 及各子命令的帮助信息查看当前安装版本的命令模式。

### 详细校验 {#detailed-validation}
JSON 结果将错误与警告区分开来。它与人类可读输出走的是同一条校验路径，具有相同的能力边界。

分别查看解析后的配置值：

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

解析后的配置可能包含敏感值。请避免在共享 CI 日志中收集完整配置；仅选择诊断所需的字段。

### 选择性校验 {#selective-validation}
`config tasks validate` 用于检查任务定义。若要检查其他配置节，请使用 `config list --path` 选择该节并结合所属应用的类型检查；目前不存在通用的 `--targets` 或 `--variables` 校验开关。

## 显式拒绝加载失败 {#custom-validation}

### 校验脚本 {#validation-scripts}

将 `@xec-sh/ops` 安装为固定版本的项目依赖。将以下内容保存为 `.xec/check-config.ts` 并运行 `pnpm exec xec run .xec/check-config.ts`：

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

缺失或格式错误的指定文件会被拒绝。严格加载同时会拒绝校验警告和校验错误。此 Ops 检查不能替代 CLI 对内置命令选项的校验；当配置中声明了 `commands` 时，请将两者结合使用。如果校验需要密钥或可执行提供方，请显式限定其允许范围，而不要用空值替代。

### 执行前校验 {#pre-execution-validation}

YAML 脚本任务引用的是该脚本文件，不能在 YAML 中内联编写 JavaScript：

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### 应用规则 {#validation-rules}

请使用显式的首个步骤执行预检。任务中的 `hooks`、`dependsOn`、`schedule` 以及任意 `validation` 规则均未实现。若需依赖图编排，请使用 [Pipeline API](../../ops/pipeline.md)；若需应用特定规则，请编写由任务调用的类型化函数。

## 诊断被拒绝的配置 {#common-validation-errors}

| 诊断信息 | 检查项 |
| --- | --- |
| YAML 加载失败 | 语法以及由 `--config` 或 `configFilePath` 选中的准确文件 |
| 缺失或无效的版本 | 配置 `version`（例如 `"1.0"`）；它与 Xec 软件包版本号相互独立 |
| 无效的 SSH 端口 | 1 到 65535 之间的数字 |
| 缺失容器或 Pod 引用 | `container`/`image` 或 `pod`/`selector` 目标字段 |
| 无效的任务 | `command`、`script` 或 `steps` 三者之一，以及受支持的任务字段 |
| 配置档继承错误 | 指定的基配置档存在且继承关系无环 |
| 不受支持的密钥提供方 | 已实现的提供方之一：`local`、`env` 或 `git` |
| 无效的命令默认值 | 对应命令实际 CLI 模式中的选项名称和类型 |

### 缺失必填字段 {#missing-required-fields}
请校验生效后的配置，并确认加载了预期的来源文件。默认值可能会填充某些字段，它们的存在并不代表文件本身显式声明了这些字段。

### 无效引用 {#invalid-references}
对照目标配置检查目标名称或嵌套任务标识符。仅结构合法并不足以证明远程资源真实存在。

### 循环依赖 {#circular-dependencies}
消除配置档继承和嵌套任务调用中的循环。对于依赖 DAG，请使用 Pipeline API，而不要依赖不受支持的任务步骤 `dependsOn` 字段。

### 类型不匹配 {#type-mismatches}
使用已声明的任务参数类型，并显式转换外部输入。类似 `"8080"` 的字符串不会自动成为应用级的端口数值。

变量是数据，而非模式声明：定义 `vars.port` 并不会确立最小值、最大值或业务规则。请在适用处声明任务参数类型，并在代码中校验领域约束。对于未定义的值，仅当默认值具备有效的运维语义时才刻意使用它。

## 变量 {#variable-validation}

### 未定义变量 {#undefined-variables}
显式提供所需的值。默认值应当代表一个合理有效的选择，而不应用于掩盖缺失的凭据、目标或发布标识。

### 变量解析 {#variable-resolution}
使用 `config get vars.NAME` 获取指定的值。任务参数在调用上下文中解析；仅检查定义无法提供其运行时输入。

### 循环引用 {#circular-references}
确保编写的变量引用无环。校验器的直接自引用检查并不能证明每一种可能的插值图都能完成解析。

## 目标 {#target-validation}

### 连通性 {#connectivity-testing}
显式选择只读探针和超时时间。一次成功的探测仅能证明当时观察到的该能力与目标可用。

### SSH {#ssh-target-validation}
模式校验会检查主机和端口。身份认证、主机密钥信任以及命令权限由 SSH 操作本身确立，而非由 YAML 校验确立。

### Docker {#docker-target-validation}
声明容器或镜像以及类型正确的卷/端口列表。Docker 适配器负责资产清单、守护进程错误和就绪状态；校验不会拉取镜像。

### Kubernetes {#kubernetes-target-validation}
声明 Pod 或选择器以及预期的命名空间/上下文。Kubernetes 操作负责确立集群访问权限、资源选择和权限控制。

## 任务 {#task-validation}

### 执行形式 {#task-structure}
每个任务选择一种执行形式：命令、脚本路径或步骤列表。不受支持的可执行字段会被直接拒绝，而不会被当作有效能力处理。

### 步骤依赖 {#step-dependencies}
使用有序步骤或任务的有界并行模式。YAML 步骤没有 `dependsOn` DAG 契约；该能力由独立的 Pipeline API 提供。

### 参数 {#parameter-validation}
声明 `required`、`type` 以及适用约束（如枚举 `values` 或数值 `min`/`max`）。跨字段的业务规则请在所属函数中检查。

## 配置档 {#profile-validation}

### 继承 {#inheritance-chain}
确保基配置档已定义且 `extends` 链无环。校验操作员实际选中的配置档，包括拆分的独立配置档文件。

### 合并 {#profile-merging}
使用 `config --profile staging view` 查看选定配置档的生效视图。在该加载器中，配置档会覆盖项目级和环境变量派生的配置；请参阅[来源优先级](../../ops/config.md#config-sources-priority-order)。

## 检查目标环境 {#environment-validation}

### 环境检查 {#environment-checks}

配置校验不会连接 SSH 服务器、拉取 Docker 镜像、查询 Kubernetes 或检查应用健康状态。请使用即将执行实际操作的同一显式目标来添加只读检查。例如，在审查并记录 SSH 主机密钥之后：

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

这个独立脚本会在 `finally` 中释放其默认引擎。在共享应用中，由该引擎的持有者控制其销毁。仅探测操作所需的能力。服务器可达并不代表磁盘空间充足、权限足够或服务健康；这些条件需通过所属应用 API 来确立。探测失败后绝不能回退到本地执行。

### 资源检查 {#resource-validation}
通过目标自身的常规 API 度量所需的磁盘、内存或服务容量。切勿把本地机器的资源容量当作远程目标的可用依据。

## 自动化与报告 {#continuous-validation}

### 提交前反馈 {#pre-commit-hooks}
提交前检查可以在编辑后缩短反馈周期。请将其作用域限制在变更的输入上；它的通过不能替代后续部署的授权决策。

### CI 集成 {#cicd-integration}

在执行变更操作之前，先运行显式严格检查和受影响项目的检查。在锁文件中固定 CLI 和库的版本，安装冻结的依赖项，并且仅针对其实际检查过的精确输入复用成功结果。提交前检查是有用的反馈；部署路径仍保有最终的准入决策权。

### 操作验收 {#automated-testing}
同时覆盖失败路径与成功路径：缺失文件、格式错误的 YAML、不受支持的任务字段、被拒绝的信任关系以及不可用的目标。请使用一次性测试夹具（fixture）；配置测试绝不能产生部署到生产环境的副作用。

### 结构化 CLI 结果 {#validation-reports}

#### 保存报告 {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### 结果字段 {#report-format}

结果具有以下结构：

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

当报告存在错误时，CLI 会返回非零退出码。警告与错误是分开统计的。请保留退出状态和诊断信息；切勿仅凭输出文件存在就推断校验成功。上文提到的 0.13.0 加载器局限性同样适用于该 JSON 结果。目前没有内置的 HTML 报告或隐式连通性测试。

## 校验策略 {#best-practices}

### 在输入边界处校验 {#1-validate-early-and-often}
在产生任何副作用之前拒绝无效输入，然后将已校验的值一路传递到执行操作中，避免后续重新解析不同的数据。

### 使用显式严格加载器 {#2-use-strict-mode}
对于 0.13.0，当被跳过的文件必须作为硬性失败处理时，请使用上述库级检查。CLI 没有与 `config validate --strict` 等价的选项。

### 保持检查可复现 {#3-automate-validation}
固定工具链和依赖版本。将可复用的验收结果绑定到实际的配置与产物标识，而不仅仅是一个时间戳。

### 解释每条规则 {#4-document-validation-rules}
在所属任务或 API 旁说明失败原因和纠正措施。不要把任意的 `vars.validation` 数据声明为可执行策略。

### 分离静态检查与实时检查 {#5-progressive-validation}
在准备阶段运行静态检查。在临近依赖目标状态的操作前再检查动态变化的目标状态，同时避免重复执行未发生变更的构建或测试。

## 故障排查 {#troubleshooting}

### 定位失败位置 {#validation-failures}

首先确认当前安装的版本、选中的文件以及激活的配置档。将失败逐层缩小到其所属层级：YAML 加载、配置校验、目标解析，最后才是操作执行。预览模式不会实际运行操作，也无法证明其运行时结果。请勿在诊断附件中包含密钥信息。

### 修正所属输入 {#common-solutions}
修复所选的文档、目标或参数。不要通过重试变更操作来试探配置错误是否消失，也不要屏蔽加载警告。

## 应用校验结果 {#next-steps}
仅当所需输入和目标状态均已确立后才继续执行。对于结果未知的操作，请保留显式的恢复决策；成功的校验不能把未确认的部署变成已知失败。

## 另请参阅 {#see-also}

- [配置来源与字段](../config-file.md)
- [CLI 配置命令](../../commands/built-in/config.md)
- [任务及其执行限制](../tasks/overview.md)
- [环境变量值](../variables/environment.md)
- [配置故障排查](./troubleshooting.md)
