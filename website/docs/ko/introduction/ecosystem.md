---
sidebar_position: 5
sidebar_label: "생태계"
title: "Xec 생태계"
description: "Xec 생태계 개요 — 패키지, 아키텍처 및 통합"
slug: "/ko/docs/introduction/ecosystem"
locale: "ko"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Xec 생태계 {#the-xec-ecosystem}

Xec는 명령어 실행, SSH 연결, 운영(operations), 스크립트 로딩, 터미널 UI 및 테스트 인프라를 명확한 소유권을 가진 패키지들로 분리합니다. CLI는 프로젝트 자동화를 위해 이러한 기능들을 조합합니다. 다음 예제들은 Xec 0.13.10을 기준으로 합니다. SSH 패키지는 0.13.0에서 처음 출시되었습니다.

## 아키텍처 {#architecture}

패키지들은 계층을 이룹니다. 실행 엔진 및 기타 기반 패키지 위에 구축된 운영 라이브러리 위에 얇은 CLI가 놓여 있습니다. 화살표는 각 패키지가 의존하는 대상을 가리킵니다. `@xec-sh/testing`은 독립적으로 존재하며 테스트 스위트에서만 사용됩니다.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## 패키지 {#packages}

이 예제들을 사용하기 전에 [pnpm 12용 프로젝트 레지스트리](./installation.md#project-installation)를 구성하세요. 동일한 URL이 Xec와 공개 의존성을 제공합니다.

### @xec-sh/core {#xec-shcore}
셸 실행 엔진입니다. 로컬, SSH, Docker 컨테이너 또는 Kubernetes 파드에서 명령어를 실행할 때 사용합니다.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

자체 보유 SSH 클라이언트로서 호스트 신뢰, 암호화, 연결 리스(lease), 채널, SFTP 및 포워딩을 담당합니다. Core는 이러한 메커니즘을 이 패키지에 위임합니다. 터미널이나 파일 관리자와 같은 애플리케이션은 명령어 실행과 독립적으로 이 패키지를 사용할 수 있습니다. SSH API에 대해서는 [SSH 라이브러리 가이드](../ssh/overview.md) 및 [ssh2와의 비교](../ssh/comparison.md)를 참조하세요.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

이 선택적 패키지는 Linux x64 및 arm64 환경에서 동기화된 일반 파일을 게시(publish)합니다. `renameNoReplace`는 열린 디렉터리 핸들과 해당 디렉터리 내의 두 이름을 인수로 받습니다. 대상이 이미 존재하면 `EEXIST`를 반환합니다. 실패한 디렉터리 동기화는 게시가 이미 발생했음을 보고합니다. 호출자는 이 구분을 사용하여 중단 이후 레코드를 조정할 수 있습니다.

`describeLinuxTree`는 전달 전에 신뢰할 수 있는 소스 트리를 기록합니다. `linuxTreeVerifierPath`는 x64 또는 arm64용 독립 정적 검증기의 경로를 찾습니다. 수신 측 관리자는 설치 프로그램을 실행하기 전에 스테이징된 전체 Linux 트리를 검증할 수 있습니다. 검증기는 소유권, 권한, 콘텐츠 및 내부 심볼릭 링크를 검사합니다. 검증기는 전송 경로 외부에 보관하고 별도로 인증하세요.

### @xec-sh/ops {#xec-shops}
DevOps 운영 라이브러리입니다. CLI 없이도 어떤 프로젝트에서든 독립적으로 사용할 수 있습니다.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
프롬프트, 스피너, 테이블, 색상 등 CLI 인터페이스를 구축하기 위한 TUI 컴포넌트입니다.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
스크립트 로딩, 모듈 해석, REPL, TypeScript 변환을 담당합니다.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Docker/SSH/Kubernetes 테스트 환경을 위한 Vitest 헬퍼입니다. Vitest 5.1이 필수 피어 의존성이며, `*.test.ts` 파일에서 `pnpm exec vitest run`으로 실행하세요.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
`xec` 명령줄 도구로서 `@xec-sh/ops` 위의 얇은 래퍼입니다.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## 패키지 선택 기준 {#when-to-use-which-package}

| 사용 사례 | 패키지 |
|----------|---------|
| SSH 채널, 파일 전송 및 연결 소유권 | `@xec-sh/ssh` |
| TypeScript 기반 셸 스크립팅 | `@xec-sh/core` |
| DevOps 자동화 라이브러리 | `@xec-sh/ops` |
| CLI 도구 구축 | `@xec-sh/kit` |
| 스크립트/모듈 로딩 | `@xec-sh/loader` |
| 테스트 인프라 | `@xec-sh/testing` |
| 바로 사용 가능한 CLI | `@xec-sh/cli` |

## 핵심 설계 원칙 {#key-design-principles}

1. **라이브러리 우선** — 모든 기능은 라이브러리(`core`, `ops`)에 있으며 CLI는 단순한 얇은 래퍼입니다
2. **벤더 종속성 제로** — 모든 패키지를 독립적으로 사용할 수 있습니다
3. **타입 안전성** — strict 모드의 완전한 TypeScript 지원, 공개 API에 `any` 없음
4. **크로스 런타임** — Node.js, Bun, Deno에서 동작합니다
5. **조합 가능성** — 필요에 따라 패키지를 자유롭게 조합하여 사용합니다
6. **프로덕션 준비 완료** — 연결 풀링, 재시도 정책, 상태 확인, 시크릿 관리 제공
