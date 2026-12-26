---
sidebar_position: 2
title: "로컬 개발 환경"
description: "Xec를 사용하여 로컬 개발 환경 설정 및 관리하기"
slug: "/ko/docs/guides/development/dev-environments"
locale: "ko"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# 로컬 개발 환경 {#local-development-environments}

## 문제 {#problem}

개발 팀에는 프로덕션 환경과 일치하는 일관되고 재현 가능한 로컬 환경이 필요합니다. 수동 설정은 "내 머신에서는 작동함" 문제, 설정 불일치(drift), 그리고 신규 개발자 온보딩 시간 낭비로 이어집니다.

## 사전 요구 사항 {#prerequisites}

- Xec CLI 설치됨 (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker 설치됨 (컨테이너 기반 환경용)
- Xec 설정에 대한 기본 이해

## 해결 방법 {#solution}

### 1단계: 개발 환경 초기화 {#step-1-initialize-your-development-environment}

개발 환경을 정의하기 위해 `.xec/config.yaml` 파일을 생성하세요:

```yaml
name: my-app-dev
description: Local development environment

targets:
  local:
    type: local
    env:
      NODE_ENV: development
      DEBUG: "app:*"
  
  containers:
    database:
      type: docker
      image: postgres:15
      ports:
        - "5432:5432"
      env:
        POSTGRES_USER: dev
        POSTGRES_PASSWORD: dev
        POSTGRES_DB: myapp
      volumes:
        - ./data/postgres:/var/lib/postgresql/data
    
    redis:
      type: docker
      image: redis:7-alpine
      ports:
        - "6379:6379"

tasks:
  setup:
    description: Setup development environment
    steps:
      - name: Install dependencies
        command: npm install
      
      - name: Start services
        task: start-services
      
      - name: Run migrations
        command: npm run migrate
      
      - name: Seed database
        command: npm run seed
  
  start-services:
    description: Start all development services
    steps:
      - name: Start database
        command: docker start myapp-postgres || docker run -d --name myapp-postgres -p 5432:5432 -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=myapp postgres:15
      
      - name: Start Redis
        command: docker start myapp-redis || docker run -d --name myapp-redis -p 6379:6379 redis:7-alpine
      
      - name: Wait for services
        command: |
          echo "Waiting for services to be ready..."
          while ! nc -z localhost 5432; do sleep 1; done
          while ! nc -z localhost 6379; do sleep 1; done
          echo "All services ready!"
  
  dev:
    description: Start development server
    steps:
      - name: Ensure services running
        task: start-services
      
      - name: Start dev server
        command: npm run dev
        interactive: true
```

### 2단계: 환경별 스크립트 생성 {#step-2-create-environment-specific-scripts}

`.xec/scripts/dev-setup.js`에 개발 스크립트를 생성하세요:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';
import { existsSync } from 'node:fs';

// Check required tools
async function checkRequirements() {
  const checks = [
    { cmd: 'node --version', name: 'Node.js', min: '18.0.0' },
    { cmd: 'npm --version', name: 'npm', min: '8.0.0' },
    { cmd: 'docker --version', name: 'Docker' }
  ];

  for (const check of checks) {
    try {
      const version = await $.exec(check.cmd).text();
      console.log(`✓ ${check.name}: ${version}`);
    } catch (error) {
      console.error(`✗ ${check.name} not found`);
      process.exit(1);
    }
  }
}

// Setup environment variables
async function setupEnv() {
  const envFile = '.env.local';
  
  if (!existsSync(envFile)) {
    console.log('Creating .env.local from template...');
    await $`cp .env.example ${envFile}`;
    
    // Generate secrets
    const secret = await $`openssl rand -hex 32`.text();
    await $`sed -i '' 's/JWT_SECRET=.*/JWT_SECRET=${secret}/' ${envFile}`;
  }
}

// Main setup
async function main() {
  console.log('🚀 Setting up development environment...\n');
  
  await checkRequirements();
  await setupEnv();
  
  // Run setup task
  await $`xec run setup`;
  
  console.log('\n✅ Development environment ready!');
  console.log('Run "xec run dev" to start the development server');
}

main().catch(console.error);
```

### 3단계: 다중 환경 관리 {#step-3-manage-multiple-environments}

다양한 개발 시나리오를 위한 프로필을 생성하세요:

```yaml
# .xec/config.yaml
profiles:
  default:
    env:
      NODE_ENV: development
      API_URL: http://localhost:3000
  
  testing:
    env:
      NODE_ENV: test
      DATABASE_URL: postgres://test:test@localhost:5432/test
  
  staging:
    env:
      NODE_ENV: staging
      API_URL: https://staging.example.com

commands:
  env:
    switch:
      description: Switch environment profile
      options:
        - name: profile
          type: string
          required: true
          choices: [default, testing, staging]
      action: |
        echo "Switching to ${profile} environment..."
        xec config set profile ${profile}
        xec run setup
```

### 4단계: 컨테이너 기반 개발 {#step-4-container-based-development}

완전히 컨테이너화된 개발 환경을 구성하려면:

```yaml
# docker-compose.xec.yaml
version: '3.8'

services:
  app:
    build: .
    volumes:
      - .:/app
      - /app/node_modules
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
    command: npm run dev
    depends_on:
      - postgres
      - redis
  
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: myapp
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine

volumes:
  postgres_data:
```

Xec와 함께 사용하세요:

```javascript
#!/usr/bin/env xec
// .xec/scripts/docker-dev.js

import { $ } from '@xec-sh/core';

const compose = $.docker().compose('docker-compose.xec.yaml').withProject('myapp-dev');

// Start development environment
await compose.up();

// Follow logs
await compose.logs('app', true);
```

### 5단계: 핫 리로드 및 파일 감시 {#step-5-hot-reload-and-file-watching}

소스가 변경될 때 명령어, 작업 또는 스크립트를 실행하려면 CLI의 감시기(watcher)를 사용하세요. 로컬 감시기는 디바운싱과 명시적 폴링 모드를 지원합니다.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

네이티브 변경 알림이 신뢰할 수 없는 파일 시스템에서는 폴링(polling)을 선택하세요.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

확인(check) 명령어가 자체 빌드 및 테스트 의존성을 책임지도록 유지하세요. 명명된 작업의 경우 프로젝트의 Xec 작업 선언과 함께 `--task check`를 사용하세요.

## 모범 사례 {#best-practices}

1. **환경 버전 관리**
   - `.xec/config.yaml`을 항상 커밋하세요
   - `.env.example` 템플릿을 사용하세요
   - 환경별 요구 사항을 문서화하세요

2. **의존성 격리**
   - 서비스에 컨테이너를 사용하세요
   - 전역 설치를 피하세요
   - 버전을 명시적으로 고정하세요

3. **모든 작업 자동화**
   - 단일 명령어 설정
   - 자동화된 상태 확인(health check)
   - 자체 문서화되는 스크립트

4. **환경 동등성 유지**
   - 프로덕션 버전과 일치시키세요
   - 동일한 설정 구조를 사용하세요
   - 프로덕션과 유사한 데이터로 테스트하세요

5. **빠른 피드백 루프**
   - 코드 변경 시 핫 리로드
   - 자동 테스트 실행
   - 즉각적인 오류 알림

## 흔한 함정 {#common-pitfalls}

1. **하드코딩된 경로**
   - ❌ `/Users/john/projects/myapp`
   - ✅ 상대 경로 또는 `${XEC_PROJECT_ROOT}` 사용

2. **상태 확인 누락**
   - ❌ 서비스가 즉시 준비된다고 가정
   - ✅ 항상 서비스가 정상(healthy) 상태가 될 때까지 대기

3. **커밋되지 않은 환경 파일**
   - ❌ `.env.example` 업데이트 누락
   - ✅ git 훅을 사용하여 업데이트 여부 확인

4. **리소스 충돌**
   - ❌ 사용 가능 여부를 확인하지 않고 고정 포트 사용
   - ✅ 동적 포트를 사용하거나 바인딩 전에 확인

## 문제 해결 {#troubleshooting}

### 문제: 포트가 이미 사용 중임 {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### 문제: 컨테이너 권한 {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### 문제: 느린 파일 동기화 {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### 문제: 환경 변수가 로드되지 않음 {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## 관련 가이드 {#related-guides}

- [디버깅](./debugging.md) - Xec 스크립트 디버깅
- [컨테이너 오케스트레이션](../infrastructure/container-orchestration.md) - 고급 Docker 워크플로
