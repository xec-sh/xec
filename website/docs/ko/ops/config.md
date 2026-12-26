---
sidebar_position: 8
sidebar_label: "설정"
title: "설정 관리"
description: ".xec 설정의 로딩, 검증 및 변수 보간"
slug: "/ko/docs/ops/config"
locale: "ko"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# 설정 관리 {#configuration-management}

프로필, 변수 보간 및 비밀 정보 해석을 지원하는 완전히 사용자 정의 가능한 다중 소스 설정 시스템입니다.

## 기본 사용법 {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## 전체 사용자 정의 {#full-customization}

설정 로딩의 모든 측면을 사용자 정의할 수 있습니다:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  // Where to look
  projectRoot: '/my/project',
  globalHomeDir: '/etc/myapp',

  // Config directory and file names
  configDirName: '.myapp',                         // Default: '.xec'
  configFileNames: ['config.yaml', 'config.yml'], // Default: ['config.yaml', 'config.yml']
  rootConfigFileNames: ['myapp.yaml'],              // Default: ['xec.yaml', 'xec.yml']

  // Profiles
  profile: 'staging',
  profilesDirName: 'environments',                  // Default: 'profiles'

  // Storage paths
  secretsDir: '/var/secrets/myapp',
  moduleCacheDir: '/tmp/myapp-cache',

  // Additional config search paths
  extraConfigPaths: ['/etc/myapp/global.yaml'],

  // Custom defaults
  defaults: {
    version: '1.0',
    commands: { run: { defaultTimeout: '60s' } },
  },

  // Environment variable prefix
  envPrefix: 'MYAPP_',                              // Default: 'XEC_'

  // Secrets
  secretProvider: {
    type: 'env',
  },
});
```

## 설정 소스(우선순위 순) {#config-sources-priority-order}

1. **활성 프로필** (예: `.myapp/environments/staging.yaml`)
2. **환경 변수 재정의** (`MYAPP_*` 또는 `XEC_*`)
3. **접두사가 붙은 `CONFIG` 환경 변수로 지정한 파일**
4. **프로젝트 설정** (예: `.myapp/config.yaml`)
5. **전역 설정** (예: `/etc/myapp/config.yaml`)
6. **내장 및 호출자가 제공한 기본값**

높은 우선순위의 소스가 낮은 우선순위의 소스를 덮어씁니다. 중첩 객체는 깊은 병합(deep merge)됩니다. 프로젝트 탐색은 일치하는 첫 번째 설정 파일을 로드하며, 이전 후보가 없을 경우 루트 파일 이름도 포함합니다.

## 변수 보간 {#variable-interpolation}

```yaml
# config.yaml
vars:
  app_name: myapp
  version: "1.0.0"

targets:
  hosts:
    production:
      host: "${env.PROD_HOST}"
      user: "${env.PROD_USER}"

tasks:
  deploy:
    command: "docker image inspect ${vars.app_name}:${vars.version}"
```

## 비밀 정보 해석 {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

구현된 비밀 정보 제공자는 `local`, `env`, `git`입니다. 타입 유니온에 제공자 이름이 있다고 해서 구현되어 있는 것은 아니므로 Vault, AWS Secrets Manager, 1Password는 이 관리자를 통해 사용할 수 없습니다. 누락된 비밀 정보를 빈 값으로 대체하지 마세요. [비밀 정보 저장소](./secrets.md)를 참고하세요.

수락(admission) 검사에는 명시적 `configFilePath`와 함께 `strict: true`를 사용하세요. 0.13.0의 비엄격(non-strict) 로더는 잘못된 형식의 YAML을 건너뛰고 기본값으로 계속 진행할 수 있습니다. [검증](../configuration/advanced/validation.md)을 참고하세요.

## 설정 저장 {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
