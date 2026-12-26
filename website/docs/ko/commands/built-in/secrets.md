---
title: "secrets"
description: "CLI에서 시크릿을 안전하게 관리합니다"
slug: "/ko/docs/commands/built-in/secrets"
locale: "ko"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

시크릿과 민감한 구성 데이터를 안전하게 관리합니다.

## 개요 {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## 설명 {#description}

`secrets` 명령은 비밀번호, API 키, 토큰, 인증서와 같은 민감한 데이터를 안전하게 저장하고 관리하는 기능을 제공합니다. 시크릿은 저장 시 암호화되며 구성 파일과 스크립트에서 참조할 수 있습니다.

## 하위 명령 {#subcommands}

### set {#set}

시크릿 값을 설정합니다. 터미널에서는 마스킹된 프롬프트를 통해 값을 입력받으며, stdin이 파이프로 연결된 경우에는 파이프로 전달된 입력(끝의 개행 문자 1개 제외)이 값이 됩니다.

```bash
xec secrets set <key> [options]
```

**옵션:**
- `--value <value>` - 시크릿 값. 명령이 실행되는 동안 프로세스 목록에 노출되므로 프롬프트나 stdin 사용을 권장합니다.

**예제:**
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

시크릿 값을 조회합니다.

```bash
xec secrets get <key>
```

**예제:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

모든 시크릿 키 목록을 표시합니다(값은 절대 표시되지 않습니다).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json`은 `{ "secrets": [...], "total": n }`을 반환하며, 하위 명령이나 명령 그룹 어느 쪽에 작성해도 동일하게 동작합니다. 즉 `secrets list -o json`과 `secrets -o json list`는 같은 요청입니다. (0.10.2 이전까지는 이 명령이 자체 파서를 사용하여 `-o`에 대해 "unknown option" 응답을 반환했기 때문에 모든 표준 플래그가 빠져 있었습니다.)

**예제:**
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

시크릿을 삭제합니다.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**옵션:**
- `-f, --force` - 확인 프롬프트 건너뛰기

**예제:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

무작위 시크릿을 생성합니다.

```bash
xec secrets generate <key> [options]
```

**옵션:**
- `-l, --length <length>` - 시크릿 길이 (기본값: 32)
- `-f, --force` - 확인 없이 기존 시크릿 덮어쓰기

**예제:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

시크릿을 내보냅니다(경고: 평문으로 출력됩니다).

```bash
xec secrets export [options]
```

**옵션:**
- `-f, --format <format>` - 출력 형식: json, env (기본값: json)
- `--force` - 확인 경고 건너뛰기

**예제:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

파일 또는 stdin에서 시크릿을 가져옵니다.

```bash
xec secrets import [options]
```

**옵션:**
- `-f, --file <file>` - 입력 파일 (지정하지 않으면 stdin 사용)
- `--format <format>` - 입력 형식: json, env (기본값: json)

**예제:**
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

## 대화형 모드 {#interactive-mode}

인수 없이 호출하면 `secrets` 명령은 대화형 모드로 진입합니다:

```bash
xec secrets
```

대화형 모드는 향상된 보안 프롬프트 및 유효성 검사와 함께 모든 시크릿 작업에 대한 메뉴 기반 인터페이스를 제공합니다. 터미널이 필요하며, 파이프나 CI 환경에서는 대신 사용할 하위 명령을 안내하는 오류와 함께 종료됩니다.

## 비대화형 사용 {#non-interactive-use}

stdout이 터미널이 아닌 경우(파이프, CI, `NO_COLOR`), 스피너, 프레임, 색상 없이 일반 텍스트 줄만 출력하므로 명령 치환으로 깔끔한 값을 캡처할 수 있습니다:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

상태 메시지는 stderr로 출력됩니다. `delete` 및 `export` 확인이나 기존 키 위에 `generate`를 실행하는 등 프롬프트가 필요한 작업은 멈춰 기다리는 대신 `--force` 없이는 거부됩니다.

## 시크릿 저장소 {#secret-storage}

### 암호화 {#encryption}

시크릿은 업계 표준 암호화를 사용하여 암호화됩니다:

- **알고리즘**: AES-256-GCM
- **키 파생**: scrypt (메모리 집약적이어서 PBKDF2가 막지 못하는 GPU 공격에 강합니다)
- **솔트(Salt)**: 시크릿별 고유 값
- **IV**: 시크릿별 고유 값

### 저장 위치 {#storage-location}

시크릿은 사용되는 프로젝트에 속합니다. 저장소는 구성 파일 옆에 위치합니다:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — 첫 사용 시 생성되며 디렉터리 전체를 제외합니다
- `.index.json` — 값이 아닌 존재하는 키 목록
- `<sha256>.secret` — 키당 하나의 암호화된 레코드, 권한 모드 0600
:::
`.gitignore`가 저장소 내부에 있는 것은 의도된 설계입니다. 시크릿은 작업 트리에 있으므로 `git add -A` 한 번으로 공개될 수 있고, 리포지토리 기록에 남은 자격 증명은 나중에 파일을 삭제해도 사라지지 않기 때문에 첫 커밋 전에 누군가 신경 쓰기를 기다리지 않고 저장소 스스로를 제외하도록 한 것입니다. 해당 파일을 직접 수정하면 수정한 내용이 유지됩니다.

이전 버전의 `~/.xec/secrets/` 아래에 있는 저장소는 읽거나 이동하지 않습니다. `xec secrets`는 원하는 항목을 복사할 수 있는 명령과 함께 이를 한 번 안내합니다:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### 프로바이더 지원 {#provider-support}

세 가지 프로바이더가 구현되어 있습니다:

- **local** (기본값): 위와 같은 암호화된 파일
- **env**: 프로세스 환경에서 읽음; 플랫폼이 이미 시크릿을 보유한 CI 환경에서 유용합니다
- **git**: 팀이 시크릿을 공유하는 방식으로 코드와 함께 커밋되는 암호화된 레코드

`vault`, `1password`, `aws-secrets`, `dotenv`는 인식되는 이름이지만 구현되어 있지 않습니다. 이를 구성하면 `local`로 조용히 폴백(fallback)하는 대신 오류를 발생시킵니다. 폴백하면 실제와 다른 위치에 값이 저장되어 있다고 착각하게 되기 때문입니다.

## 시크릿 사용 {#using-secrets}

### 명령줄에서 사용 {#on-the-command-line}

`--env`에 `secret://name`을 지정하면 여기에서 값을 읽어 원격 프로세스의 환경을 통해 전달합니다:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

`-e PGPASSWORD=hunter2`처럼 리터럴로 작성하면 값이 셸 기록, 호출 내용을 출력하는 모든 로그, 그리고 원격 측의 `ps`에 남게 됩니다. 참조 형식은 아예 명령줄의 일부가 되지 않습니다. SSH, docker, kubectl은 각각 대역 외(out of band)로 환경을 전송합니다.

또한 값은 전달되기 전에 마스커(masker)에 등록되므로 명령이 이를 출력하더라도 명령 에코, 스트리밍된 출력, 이벤트, 오류 메시지에서 가려집니다(redacted):

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

어디에도 존재하지 않는 키에 대한 참조는 아무 작업도 실행되기 전에 해당 키 이름을 명시하며 실패합니다.

## 구성에서 시크릿 사용 {#using-secrets-in-configuration}

### 변수 보간 {#variable-interpolation}

구성 파일에서 시크릿을 참조합니다:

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

### 작업 매개변수 {#task-parameters}

작업(task) 정의에서 시크릿을 사용합니다:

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

### 스크립트 액세스 {#script-access}

스크립트에서 시크릿에 액세스합니다:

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

## 시크릿 유효성 검사 {#secret-validation}

### 키 형식 {#key-format}

시크릿 키는 다음 규칙을 따라야 합니다:

- 문자(A-Z, a-z)로 시작해야 함
- 문자, 숫자, 하이픈(`-`), 점(`.`), 밑줄(`_`)만 포함할 수 있음
- 예: `API_KEY`, `database.password`, `jwt-secret`

### 값 제약 조건 {#value-constraints}

- 최소 길이: 1자
- 최대 길이: 64KB
- 바이너리 데이터 지원 (base64 인코딩)
- UTF-8 텍스트 인코딩

## 내보내기 형식 {#export-formats}

### JSON 형식 {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### 환경 변수 형식 {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

참고: 환경 변수 형식은 키 앞에 `SECRET_` 접두사를 붙이고 밑줄을 사용한 대문자로 변환합니다.

## 가져오기 형식 {#import-formats}

### JSON 가져오기 {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### 환경 변수 가져오기 {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## 보안 모범 사례 {#security-best-practices}

### 시크릿 생성 {#secret-creation}

1. 시크릿 입력 시 **대화형 모드 사용** (셸 기록 노출 방지)
2. 가능하면 **무작위 시크릿 생성**
3. 목적을 나타내는 **의미 있는 이름 사용**
4. **정기적인 시크릿 교체(rotate)**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### 시크릿 사용 {#secret-usage}

1. **시크릿 값을 절대 로그에 기록하지 않기**
2. 프로세스에서 **환경 변수 사용**
3. 필요한 구성 요소로 **시크릿 범위 제한**
4. **시크릿 액세스 감사(audit)**

### 저장소 보안 {#storage-security}

1. 암호화된 시크릿 저장소의 **정기 백업**
2. **안전한 백업 저장소 사용**
3. 수명이 긴 시크릿에 대한 **키 교체**
4. **액세스 모니터링**

## 백업 및 복구 {#backup-and-recovery}

### 수동 백업 {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### 복구 {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## 시스템 간 마이그레이션 {#migration-between-systems}

### 소스에서 내보내기 {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### 대상으로 가져오기 {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

**"Permission denied" 오류:**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**"Secret not found" 오류:**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**"Decryption failed" 오류:**
- 시크릿 저장소가 손상되었거나 암호화 키가 잘못되었음을 나타냅니다
- 가능한 경우 백업에서 복원하세요
- 필요한 경우 시크릿을 다시 생성하세요

### 디버그 모드 {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## 성능 고려 사항 {#performance-considerations}

- **캐싱**: 보안을 위해 시크릿은 기본적으로 캐싱되지 않습니다
- **일괄 작업**: 여러 시크릿에는 가져오기/내보내기(import/export)를 사용하세요
- **네트워크 스토리지**: 시크릿 저장소로 네트워크 파일 시스템을 사용하지 마세요
- **키 파생**: 첫 번째 액세스 시 PBKDF2로 인해 속도가 다소 느릴 수 있습니다

## 관련 명령 {#related-commands}

- [config](config.md) - 시크릿 참조가 포함된 구성 관리
- [run](run.md) - 시크릿 액세스 권한으로 스크립트 실행
- [inspect](inspect.md) - 구성 검사(시크릿은 마스킹됨)

## 구성 {#configuration}

`.xec/config.yaml`에서 시크릿 동작을 구성할 수 있습니다:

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

## 종료 코드 {#exit-codes}

- `0` - 성공
- `1` - 일반 오류
- `2` - 잘못된 인수
- `3` - 시크릿을 찾을 수 없음
- `4` - 암호화/복호화 오류
- `5` - 권한 오류
