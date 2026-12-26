---
title: "变量概述"
description: "了解 Xec 配置中的变量系统"
slug: "/zh/docs/configuration/variables/overview"
locale: "zh"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# 变量概述 {#variables-overview}

变量提供可在整个 Xec 配置中复用的动态配置值。它们能够实现灵活且遵循 DRY（不重复自己）原则的配置，从而适应不同的环境和上下文。

## 变量类型 {#variable-types}

### 简单变量 {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### 复合变量 {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## 变量插值 {#variable-interpolation}

### 基本插值 {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### 嵌套变量 {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### 数组访问 {#array-access}

数组元素通过点号索引表示法访问（不支持 `${servers[0]}` 这样的方括号语法）：

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## 变量来源 {#variable-sources}

### 1. 配置变量 {#1-configuration-variables}

定义在 `vars` 部分：

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. 环境变量 {#2-environment-variables}

访问系统环境变量：

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. 密钥（Secrets） {#3-secrets}

访问安全敏感值：

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. 任务参数 {#4-task-parameters}

访问任务参数：

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. 命令替换 {#5-command-substitution}

`${cmd:command}` 会在**配置加载时**运行一条 shell 命令，并将其去除首尾空白后的标准输出替换到此处：

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

请保持这些命令执行快速——它们会在每次加载配置时执行。如果命令失败，配置加载也会失败并给出描述性错误。解析后的输出在保存配置时绝不会写回磁盘。

:::danger 使用该功能的配置属于可执行代码

每当任何 `xec` 命令读取该文件时，上述命令都会以你的身份并使用你的凭据运行。配置文件会像其他代码一样通过 `git clone` 获取，因此如果没有保护机制，进入目录并运行 `xec` 就会直接执行配置作者的命令。

因此，Xec 会拒绝加载包含 `${cmd:...}` 的配置，直到你明确批准它为止，并且会提前向你展示它将运行的命令：

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

批准记录绑定的是文件的**内容**，因此编辑文件后会再次请求确认——已批准的配置无法被静默篡改为其他内容。`xec config trust --revoke` 可撤销批准；`--list` 可查看所有已批准的配置。

在运行自有配置的流水线中，`XEC_TRUST_CONFIG=1` 会在本次运行中临时批准而不记录任何内容。请仅在配置文件完全归你所有时设置它。

不使用命令替换的配置永远不会触发此拦截，也不会弹出提示。
:::

## 变量作用域 {#variable-scope}

### 全局作用域 {#global-scope}

在任何地方均可用：

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### 配置文件（Profile）作用域 {#profile-scope}

覆盖全局变量：

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### 任务作用域 {#task-scope}

任务没有独立的 `vars:` 部分——请使用带默认值的任务参数来定义任务级局部变量：

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### 步骤作用域 {#step-scope}

步骤的输出可以注册为变量供后续步骤使用。注册的值是该步骤**去除首尾空白后的字符串输出**：

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## 默认值 {#default-values}

默认值使用单个冒号——第一个 `:` 之后的所有内容都会作为默认值。**不支持** Bash 风格的 `:-` 语法（如果写成 `${env.PORT:-8080}`，默认值字面上会变成 `-8080`）：

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

没有默认值的引用在无法解析时会导致配置加载失败：

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## 插值能做什么与不能做什么 {#what-interpolation-can-and-cannot-do}

插值是**路径查找**，而不是表达式语言。`${...}` 内部不支持方法调用、算术运算或三元表达式：

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

对于计算值，可以在加载时通过 `${cmd:...}` 运行 shell 命令：

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

条件逻辑应放在任务的 `when:` 子句中（支持 `==`、`!=`、`<`、`<=`、`>`、`>=`、`&&`、`||`、`!` 和括号），或者放在脚本步骤中。

## 变量解析顺序 {#variable-resolution-order}

配置来源按以下顺序合并——后面的来源会覆盖前面的来源：

1. **内置默认值** - 最低优先级
2. **全局配置** - `~/.xec/config.yaml`
3. **项目配置** - `.xec/config.yaml`（或 `xec.yaml`）
4. **`XEC_CONFIG` 文件** - 由该环境变量引用的额外配置文件
5. **`XEC_*` 环境变量** - 例如 `XEC_VARS_PORT=9000` 会设置 `vars.port`
6. **当前激活的 Profile** - 通过 `XEC_PROFILE` 选择；最高优先级

任务参数（`${params.name}`）在每次调用时传入，并在其独立的命名空间中解析，不参与上述合并。

## 转义变量 {#escaping-variables}

只有 `${...}` 序列会被插值替换。要输出字面量 `${...}`，请使用反斜杠进行转义：

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## 最佳实践 {#best-practices}

### 1. 使用描述性名称 {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. 对相关变量分组 {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. 提供默认值 {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. 为变量编写文档注释 {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. 尽早验证 {#5-validate-early}

没有默认值的引用在无法解析时会使配置加载直接失败，因此必需的值会立即暴露出来：

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## 常见问题 {#common-issues}

### 循环引用 {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### 未定义变量 {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### 类型不匹配 {#type-mismatches}

如果变量占据整个值，它会保留其 YAML 类型（数字、布尔值、对象）；如果变量嵌入在更长的字符串中，则会转为字符串：

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## 调试变量 {#debugging-variables}

### 显示解析后的值 {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## 下一步 {#next-steps}

- [环境变量](./environment.md) - 使用环境变量

## 另请参阅 {#see-also}

- [配置文件](../config-file.md) - 变量定义
- [Profiles](../profiles/overview.md) - 特定于 Profile 的变量
- [最佳实践](../advanced/best-practices.md) - 变量模式
