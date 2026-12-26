---
sidebar_position: 9
sidebar_label: "시크릿"
title: "시크릿 관리"
description: "암호화된 시크릿 저장소 및 SecretManager API"
slug: "/ko/docs/ops/secrets"
locale: "ko"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# 시크릿 관리 {#secret-management}

다양한 프로바이더 백엔드를 지원하는 암호화된 시크릿 저장소입니다.

## 사용법 {#usage}

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/path/to/secrets' },
});

// Store a secret
await secrets.set('db_password', 'my-secret-value');

// Retrieve a secret
const password = await secrets.get('db_password');

// Delete a secret
await secrets.delete('db_password');
```

## 프로바이더 {#providers}

| 프로바이더 | 설명 |
|----------|-------------|
| `local` | 암호화된 파일 저장소 (AES-256-GCM) |
| `env` | 환경 변수 |
| `dotenv` | .env 파일 |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## 설정 {#configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const config = new ConfigurationManager({
  secretProvider: {
    type: 'local',
    config: { dir: '/var/secrets/myapp' },
  },
  secretsDir: '/var/secrets/myapp',
});
```

## 설정 파일에서 사용하기 {#in-config-files}

YAML 설정에서 시크릿을 참조합니다.

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

`${secret:name}` 구문은 설정을 불러오는 동안 `VariableInterpolator`에 의해 해석됩니다.

## 암호화 {#encryption}

`local` 프로바이더는 시크릿마다 생성한 무작위 솔트(salt)로부터 **scrypt**로 키를 파생하여 **AES-256-GCM**으로 암호화합니다. 파일은 소유자 전용 권한(`0600`)으로 소유자 전용 디렉터리(`0700`)에 기록됩니다.

### 키의 구성 요소와 보호 범위 {#what-the-key-is-made-of-and-what-that-protects}

기본적으로 키 재료는 머신 식별자(macOS의 하드웨어 UUID, Linux의 `/etc/machine-id`)입니다. 이 방식만으로도 백업, 동기화된 폴더, 실수로 커밋된 저장소, 도난당한 디스크 등 다른 곳으로 파일이 유출되었을 때 저장된 파일을 무용지물로 만들기에 충분합니다.

하지만 이미 해당 머신에서 파일을 읽을 수 있는 사람을 막는 방어 수단은 **아닙니다**. 식별자는 비밀 정보가 아니므로(`/etc/machine-id`는 모든 사용자가 읽을 수 있음) 암호문*과* 로컬 접근 권한을 모두 가진 사람은 키의 양쪽 요소를 모두 손에 넣게 됩니다. 이들을 막는 1차 방어선은 파일 권한이며, 암호화는 그 뒤를 받치는 2차 계층입니다.

키가 머신이 보유하지 않은 무언가에 의존하도록 하려면 암호문(passphrase)을 추가하세요.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

암호문은 머신 식별자와 결합되므로 복호화하려면 두 가지가 모두 필요합니다. `changePassphrase()`는 모든 시크릿을 다시 암호화하며, 전부 기록하거나 전혀 기록하지 않는 방식으로 동작하므로 도중에 잘못된 암호문이 입력되더라도 저장소가 두 개의 키로 나뉘어 남지 않습니다.

머신을 잃어버려도 유지되어야 하거나 여러 사람이 공유해야 하는 시크릿이라면, 이러한 목적에 맞게 설계된 `vault`, `aws-secrets` 또는 `1password` 같은 프로바이더를 사용하세요.
