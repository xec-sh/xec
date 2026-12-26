---
title: "secrets 命令"
description: "从 CLI 安全地管理密钥"
slug: "/zh/docs/commands/built-in/secrets"
locale: "zh"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets 命令 {#secrets}

安全地管理密钥与敏感配置数据。

## 概要 {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## 说明 {#description}

`secrets` 命令为密码、API 密钥、令牌和证书等敏感数据提供安全的存储与管理能力。密钥在静态存储时会经过加密，并可在配置文件和脚本中引用。

## 子命令 {#subcommands}

### set {#set}

设置密钥值。在终端中运行时会通过掩码提示符请求输入值；当通过 stdin 管道传入时，管道输入内容即作为密钥值（会去掉末尾的一个换行符）。

```bash
xec secrets set <key> [options]
```

**选项：**
- `--value <value>` - 密钥值。在命令运行期间该值会在进程列表中可见 —— 建议优先使用交互式提示或 stdin。

**示例：**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

获取密钥值。

```bash
xec secrets get <key>
```

**示例：**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

列出所有密钥键名（绝不会显示密钥值）。

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` 会输出 `{ "secrets": [...], "total": n }`，且放在子命令或命令组上均可生效 —— `secrets list -o json` 与 `secrets -o json list` 为同一请求。（在 0.10.2 之前，此处缺少所有标准标志：该命令曾使用自建解析器，并对 `-o` 返回 "unknown option"。）

**示例：**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

删除密钥。

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**选项：**
- `-f, --force` - 跳过确认提示

**示例：**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

生成随机密钥。

```bash
xec secrets generate <key> [options]
```

**选项：**
- `-l, --length <length>` - 密钥长度（默认值：32）
- `-f, --force` - 不经确认直接覆盖已有密钥

**示例：**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

导出密钥（警告：输出为明文）。

```bash
xec secrets export [options]
```

**选项：**
- `-f, --format <format>` - 输出格式：json、env（默认值：json）
- `--force` - 跳过确认警告

**示例：**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

从文件或 stdin 导入密钥。

```bash
xec secrets import [options]
```

**选项：**
- `-f, --file <file>` - 输入文件（未提供时从 stdin 读取）
- `--format <format>` - 输入格式：json、env（默认值：json）

**示例：**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## 交互模式 {#interactive-mode}

不带参数调用时，secrets 命令将进入交互模式：

```bash
xec secrets
```

交互模式为所有密钥操作提供菜单驱动界面，并附带增强的安全提示与校验。该模式需要终端环境；在管道或 CI 中运行时会直接退出并报错，提示应改用的子命令。

## 非交互式使用 {#non-interactive-use}

当 stdout 不是终端时（如管道、CI、`NO_COLOR`），输出仅为纯文本行 —— 不包含加载动画、边框或颜色 —— 从而确保命令替换能捕获干净的值：

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

状态信息会输出到 stderr。任何需要交互确认的操作 —— `delete` 和 `export` 的确认提示、`generate` 覆盖已有键时的提示 —— 在未指定 `--force` 时都会直接拒绝执行，而不是挂起等待。

## 密钥存储 {#secret-storage}

### 加密机制 {#encryption}

密钥采用行业标准加密算法进行加密：

- **算法**：AES-256-GCM
- **密钥派生**：scrypt，具有内存困难特性，可抵御 PBKDF2 无法抵御的 GPU 攻击
- **盐值（Salt）**：每个密钥独立生成
- **初始向量（IV）**：每个密钥独立生成

### 存储位置 {#storage-location}

密钥归属于使用它们的项目。密钥存储库位于配置文件旁：

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — 首次使用时写入；排除整个目录
- `.index.json` — 记录存在的键，不包含其值
- `<sha256>.secret` — 每个键对应一条加密记录，权限为 0600
:::
将 `.gitignore` 放在存储目录内是刻意的设计。密钥位于工作树中，一旦执行 `git add -A` 就可能被意外发布，而且事后删除文件并不会清除仓库历史中的凭据 —— 因此存储库会主动将自身排除，而不是指望有人在首次提交前提前想到这一点。如果你自行编辑了该文件，你的修改会被保留。

早期版本中位于 `~/.xec/secrets/` 的存储库不会被读取或自动迁移。`xec secrets` 会提示一次，并给出用于复制所需密钥的命令：

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### 提供者支持 {#provider-support}

目前已实现三种提供者（Provider）：

- **local**（默认）：如上所述的加密文件
- **env**：从进程环境变量读取；适用于平台本身已托管密钥的 CI 环境
- **git**：将加密记录随代码一同提交，适合以这种方式共享密钥的团队

`vault`、`1password`、`aws-secrets` 和 `dotenv` 属于已识别但尚未实现的名称。配置这些名称会直接报错，而不会静默回退到 `local` —— 静默回退会让你误以为密钥存放在了实际并不存在的位置。

## 使用密钥 {#using-secrets}

### 在命令行中使用 {#on-the-command-line}

在 `--env` 中使用 `secret://name` 会在此处读取密钥值，并通过远程进程的环境变量将其传递过去：

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

如果按字面值传入 —— 例如 `-e PGPASSWORD=hunter2` —— 该值会留在你的 shell 历史记录、回显调用参数的日志以及远端的 `ps` 输出中。而密钥引用根本不会进入命令行：SSH、docker 和 kubectl 都会通过带外方式传输环境变量。

在传输之前，密钥值还会注册到掩码器（masker）中，因此即使命令将其打印出来，它也会在命令回显、流式输出、事件和错误消息中被脱敏：

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

如果引用了一个不存在的键，命令会在任何目标上执行之前就失败，并指明该键名。

## 在配置中使用密钥 {#using-secrets-in-configuration}

### 变量插值 {#variable-interpolation}

在配置文件中引用密钥：

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### 任务参数 {#task-parameters}

在任务定义中使用密钥：

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### 脚本访问 {#script-access}

在脚本中访问密钥：

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## 密钥校验 {#secret-validation}

### 键名格式 {#key-format}

密钥键名必须遵循以下规则：

- 以字母开头（A-Z、a-z）
- 仅包含字母、数字、连字符、点号和下划线
- 示例：`API_KEY`、`database.password`、`jwt-secret`

### 值约束 {#value-constraints}

- 最小长度：1 个字符
- 最大长度：64KB
- 支持二进制数据（base64 编码）
- UTF-8 文本编码

## 导出格式 {#export-formats}

### JSON 格式 {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### 环境变量格式 {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

注意：环境变量格式会为键名添加 `SECRET_` 前缀，并转换为大写字母与下划线格式。

## 导入格式 {#import-formats}

### JSON 导入 {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### 环境变量导入 {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## 安全最佳实践 {#security-best-practices}

### 密钥创建 {#secret-creation}

1. **使用交互模式**输入密钥（避免留存在 shell 历史记录中）
2. **尽可能生成随机密钥**
3. **使用有意义的名称**以明确用途
4. **定期轮换密钥**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### 密钥使用 {#secret-usage}

1. **切勿记录密钥值到日志**
2. **在进程中使用环境变量**传递密钥
3. **将密钥作用域限制**在必需的组件范围内
4. **审计密钥访问情况**

### 存储安全 {#storage-security}

1. **定期备份**加密的密钥存储库
2. **安全保管备份文件**
3. 对长期使用的密钥进行**密钥轮换**
4. **监控访问行为**

## 备份与恢复 {#backup-and-recovery}

### 手动备份 {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### 恢复 {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## 跨系统迁移 {#migration-between-systems}

### 从源系统导出 {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### 导入到目标系统 {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

**"Permission denied" 错误：**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**"Secret not found" 错误：**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**"Decryption failed" 错误：**
- 表示密钥存储库已损坏或加密密钥不正确
- 若有可用备份，请从备份恢复
- 如有必要，重新创建密钥

### 调试模式 {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## 性能考量 {#performance-considerations}

- **缓存**：出于安全原因，默认不缓存密钥
- **批量操作**：对多个密钥使用导入/导出功能
- **网络存储**：避免将密钥存储在网络文件系统中
- **密钥派生**：由于需要执行密钥派生（PBKDF2），首次访问可能会较慢

## 相关命令 {#related-commands}

- [config](config.md) - 管理包含密钥引用的配置
- [run](run.md) - 在可访问密钥的环境中执行脚本
- [inspect](inspect.md) - 检查配置（密钥会被掩码脱敏）

## 配置 {#configuration}

可以在 `.xec/config.yaml` 中配置密钥行为：

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## 退出码 {#exit-codes}

- `0` - 成功
- `1` - 通用错误
- `2` - 无效参数
- `3` - 未找到密钥
- `4` - 加密/解密错误
- `5` - 权限错误
