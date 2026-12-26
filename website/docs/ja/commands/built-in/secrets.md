---
title: "secrets コマンド"
description: "CLI からシークレットを安全に管理する"
slug: "/ja/docs/commands/built-in/secrets"
locale: "ja"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

シークレットおよび機密性の高い設定データを安全に管理します。

## 概要 {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## 説明 {#description}

`secrets` コマンドは、パスワード、API キー、トークン、証明書などの機密データの安全な保存と管理を提供します。シークレットは保存時に暗号化され、設定ファイルやスクリプトから参照できます。

## サブコマンド {#subcommands}

### set {#set}

シークレットの値を設定します。ターミナルではマスクされたプロンプトで入力を求められ、stdin がパイプされている場合はパイプされた入力（末尾の改行 1 つを除いたもの）が値になります。

```bash
xec secrets set <key> [options]
```

**オプション:**
- `--value <value>` - シークレットの値。コマンド実行中にプロセスリストへ表示されるため、プロンプトまたは stdin の使用を推奨します。

**例:**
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

シークレットの値を取得します。

```bash
xec secrets get <key>
```

**例:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

すべてのシークレットキーを一覧表示します（値は表示されません）。

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` は `{ "secrets": [...], "total": n }` を返し、サブコマンドとグループのいずれに指定しても動作します（`secrets list -o json` と `secrets -o json list` は同じリクエストです）。（0.10.2 以前はすべての標準フラグが欠落しており、このコマンド独自のパーサーが `-o` に対して "unknown option" を返していました。）

**例:**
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

シークレットを削除します。

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**オプション:**
- `-f, --force` - 確認プロンプトをスキップ

**例:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

ランダムなシークレットを生成します。

```bash
xec secrets generate <key> [options]
```

**オプション:**
- `-l, --length <length>` - シークレットの長さ（デフォルト: 32）
- `-f, --force` - 確認なしで既存のシークレットを上書き

**例:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

シークレットをエクスポートします（警告: 平文で出力されます）。

```bash
xec secrets export [options]
```

**オプション:**
- `-f, --format <format>` - 出力フォーマット: json、env（デフォルト: json）
- `--force` - 確認警告をスキップ

**例:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

ファイルまたは stdin からシークレットをインポートします。

```bash
xec secrets import [options]
```

**オプション:**
- `-f, --file <file>` - 入力ファイル（指定しない場合は stdin を使用）
- `--format <format>` - 入力フォーマット: json、env（デフォルト: json）

**例:**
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

## インタラクティブモード {#interactive-mode}

引数なしで呼び出すと、`secrets` コマンドはインタラクティブモードに入ります:

```bash
xec secrets
```

インタラクティブモードでは、すべてのシークレット操作に対するメニュー駆動のインターフェースと、強化されたセキュリティプロンプトおよび検証が提供されます。実行にはターミナルが必要であり、パイプや CI 環境では代わりに使うべきサブコマンド名を示すエラーを出して終了します。

## 非インタラクティブ環境での使用 {#non-interactive-use}

stdout がターミナルでない場合（パイプ、CI、`NO_COLOR`）、出力はプレーンな行のみ（スピナー、枠線、カラーなし）となるため、コマンド置換でクリーンな値を取得できます:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

ステータスメッセージは stderr に出力されます。プロンプトを表示する操作（`delete` や `export` の確認、既存キーへの `generate`）は、ハングせずに `--force` なしでは拒否されます。

## シークレットストレージ {#secret-storage}

### 暗号化 {#encryption}

シークレットは業界標準の暗号化方式で暗号化されます:

- **アルゴリズム**: AES-256-GCM
- **鍵導出**: scrypt（メモリハードであり、PBKDF2 では防げない GPU 攻撃に耐性があります）
- **ソルト**: シークレットごとに固有
- **IV**: シークレットごとに固有

### 保存場所 {#storage-location}

シークレットは使用元のプロジェクトに属します。ストアは設定ファイルの隣に配置されます:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — 初回使用時に書き込まれ、ディレクトリ全体を除外します
- `.index.json` — 存在するキーの一覧（値は含まれません）
- `<sha256>.secret` — キーごとの暗号化済みレコード（パーミッション 0600）
:::
`.gitignore` がストア内部に配置されているのには理由があります。シークレットは作業ツリー内に置かれるため、`git add -A` 一つで公開されてしまう危険があり、一度リポジトリ履歴に入った認証情報は後からファイルを削除しても消えません。そのため、初回コミット前に誰かが除外設定を思い出すことに頼るのではなく、ストア自身が自己除外するようにしています。`.gitignore` を編集した場合、変更内容は保持されます。

以前のバージョンの `~/.xec/secrets/` にあるストアは読み取られず、移動も行われません。`xec secrets` はそれを一度だけ通知し、必要なものをコピーするためのコマンドを案内します:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### プロバイダーサポート {#provider-support}

3 つのプロバイダーが実装されています:

- **local**（デフォルト）: 上述の暗号化ファイル
- **env**: プロセスの環境変数から読み取ります。プラットフォーム側がすでにシークレットを保持している CI 環境で有用です
- **git**: コードと一緒にコミットされる暗号化済みレコード。チームでその方法で共有する場合に適しています

`vault`、`1password`、`aws-secrets`、`dotenv` は名前としては認識されますが、未実装です。これらを設定すると、黙って `local` にフォールバックするのではなくエラーになります（フォールバックしてしまうと、値が意図しない場所に保存されているにもかかわらず、指定先に保存されていると誤認してしまうためです）。

## シークレットの使用方法 {#using-secrets}

### コマンドラインでの使用 {#on-the-command-line}

`--env` に `secret://name` を指定すると、ローカルで値を読み取り、リモートプロセスの環境変数経由で受け渡します:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

`-e PGPASSWORD=hunter2` のようにリテラルで記述すると、値はシェル履歴やコマンド呼び出しを出力するログ、リモート側の `ps` に残ってしまいます。参照形式を使えばコマンドラインの一部になることは一切なく、SSH、Docker、kubectl はそれぞれ帯域外（out of band）で環境変数を送信します。

また、値は送信前にマスカー（masker）へ登録されるため、コマンドが値を出力した場合でも、コマンドエコー、ストリーム出力、イベント、エラーメッセージ内でマスク（伏せ字化）されます:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

どのプロバイダーにも存在しないキーへの参照は、どこかで何かを実行する前にそのキー名を示して失敗します。

## 設定ファイルでのシークレットの使用 {#using-secrets-in-configuration}

### 変数展開 {#variable-interpolation}

設定ファイル内でシークレットを参照します:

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

### タスクパラメータ {#task-parameters}

タスク定義でシークレットを使用します:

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

### スクリプトからのアクセス {#script-access}

スクリプト内でシークレットにアクセスします:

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

## シークレットの検証 {#secret-validation}

### キーのフォーマット {#key-format}

シークレットキーは次のルールに従う必要があります:

- 英字（A-Z、a-z）で始まること
- 英字、数字、ハイフン、ドット、アンダースコアのみを含むこと
- 例: `API_KEY`、`database.password`、`jwt-secret`

### 値の制約 {#value-constraints}

- 最小長: 1 文字
- 最大長: 64KB
- バイナリデータのサポート（Base64 エンコード）
- UTF-8 テキストエンコーディング

## エクスポート形式 {#export-formats}

### JSON 形式 {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### 環境変数形式 {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

注: 環境変数形式ではキーの先頭に `SECRET_` が付与され、アンダースコア区切りの大文字に変換されます。

## インポート形式 {#import-formats}

### JSON インポート {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### 環境変数インポート {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## セキュリティのベストプラクティス {#security-best-practices}

### シークレットの作成 {#secret-creation}

1. **インタラクティブモードを使用する**: シークレット入力時にシェル履歴に残るのを防ぎます
2. **ランダムなシークレットを生成する**: 可能な場合は自動生成を使用します
3. **わかりやすい名前を付ける**: 用途が明確にわかる名前を使用します
4. **シークレットを定期的にローテーションする**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### シークレットの使用 {#secret-usage}

1. **シークレットの値をログに出力しない**
2. **プロセス内では環境変数を使用する**
3. **シークレットのスコープを必要最小限のコンポーネントに限定する**
4. **シークレットへのアクセスを監査する**

### ストレージのセキュリティ {#storage-security}

1. **暗号化済みシークレットストアの定期的なバックアップ**
2. **バックアップの安全な保管**
3. **長期間使用するシークレットの鍵ローテーション**
4. **アクセスの監視**

## バックアップとリカバリ {#backup-and-recovery}

### 手動バックアップ {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### リカバリ {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## システム間の移行 {#migration-between-systems}

### 移行元からのエクスポート {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### 移行先へのインポート {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

**"Permission denied" エラー:**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**"Secret not found" エラー:**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**"Decryption failed" エラー:**
- シークレットストアが破損しているか、暗号化キーが誤っていることを示します
- バックアップがある場合はそこから復元してください
- 必要に応じてシークレットを再作成してください

### デバッグモード {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## パフォーマンスに関する考慮事項 {#performance-considerations}

- **キャッシュ**: セキュリティ上の理由から、シークレットはデフォルトではキャッシュされません
- **バッチ操作**: 複数のシークレットを扱う場合はインポート / エクスポートを使用してください
- **ネットワークストレージ**: シークレットストアの保存先としてネットワークファイルシステムの使用は避けてください
- **鍵導出**: PBKDF2 による影響で、初回アクセスが遅くなる場合があります

## 関連コマンド {#related-commands}

- [config](config.md) - シークレット参照を含む設定の管理
- [run](run.md) - シークレットにアクセス可能なスクリプトの実行
- [inspect](inspect.md) - 設定の確認（シークレットはマスクされます）

## 設定 {#configuration}

シークレットの動作は `.xec/config.yaml` で設定できます:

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

## 終了コード {#exit-codes}

- `0` - 成功
- `1` - 一般エラー
- `2` - 無効な引数
- `3` - シークレットが見つかりません
- `4` - 暗号化 / 復号エラー
- `5` - パーミッションエラー
