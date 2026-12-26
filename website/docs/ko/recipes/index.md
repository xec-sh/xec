---
title: "Xec 레시피 쿡북"
description: "일반적인 Xec 사용 사례를 위한 실용적인 레시피와 실제 예제"
slug: "/ko/docs/recipes"
locale: "ko"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Xec 레시피 쿡북 {#xec-recipes-cookbook}

Xec의 통합 명령 실행 시스템을 사용하여 일반적인 자동화 작업을 처리하기 위해 바로 적용할 수 있는 레시피 모음인 Xec 레시피 쿡북에 오신 것을 환영합니다.

## 📚 레시피 카테고리 {#-recipe-categories}

### 🚀 [배포](deployment/node-app-deploy.md) {#-deployment}
배포 전략 및 명시적 승인 검사

- **[Node.js 애플리케이션 배포](deployment/node-app-deploy.md)** - 검토된 전환 절차로 Node.js 애플리케이션 배포
- **[정적 사이트 배포](deployment/static-site-deploy.md)** - CDN, S3, Nginx 등에 배포
- **[Docker 컨테이너 배포](deployment/docker-deploy.md)** - 컨테이너 오케스트레이션 및 관리
- **[Kubernetes 배포](deployment/k8s-deploy.md)** - Helm을 사용하여 Kubernetes 클러스터에 배포

### 🔧 [유지 관리](maintenance/backup-restore.md) {#-maintenance}
시스템 유지 관리 및 운영 우수성

- **[로그 수집](maintenance/log-aggregation.md)** - 소스 검사 및 중앙 집중식 전송 검증
- **[백업 및 복원](maintenance/backup-restore.md)** - 종합적인 백업 전략
- **[상태 확인](maintenance/health-checks.md)** - 서비스 모니터링 및 알림
- **[인증서 갱신](maintenance/certificate-renewal.md)** - SSL/TLS 인증서 관리

### 💻 [개발](development/database-setup.md) {#-development}
개발 워크플로 및 환경 설정

- **[데이터베이스 설정](development/database-setup.md)** - 로컬 데이터베이스 구성
- **[API 모킹](development/api-mocking.md)** - 개발용 모의(mock) 서버
- **[테스트 데이터 생성](development/test-data.md)** - 결정론적 테스트 픽스처 생성
- **[핫 리로드 워크플로](development/hot-reload.md)** - 핫 리로드를 활용한 실시간 개발

### 🔌 [연동](integration/github-actions.md) {#-integration}
서드파티 서비스 및 도구 연동

- **[GitHub Actions](integration/github-actions.md)** - GitHub Actions를 활용한 CI/CD
- **[GitLab CI](integration/gitlab-ci.md)** - GitLab CI/CD 파이프라인
- **[Jenkins](integration/jenkins.md)** - Jenkins 자동화
- **[AWS 서비스](integration/aws-integration.md)** - AWS 서비스 연동

## 🎯 이 쿡북 사용 방법 {#-how-to-use-this-cookbook}

### 레시피 구조 {#recipe-structure}

각 레시피는 일관된 구조를 따릅니다:

1. **문제** - 해결하려는 과제
2. **해결 방법** - Xec으로 해결하는 방식
3. **빠른 예제** - 최소한의 동작 예제
4. **전체 레시피** - 모든 세부 사항이 포함된 전체 구현
5. **사용 예제** - 일반적인 사용 패턴
6. **모범 사례** - 권장되는 접근 방식
7. **문제 해결** - 일반적인 문제와 해결책
8. **관련 주제** - 관련 레시피 링크

### 코드 검증 {#code-verification}

JavaScript 및 TypeScript 예제는 Xec의 공개 타입을 기준으로 검증되었습니다. 원격 서비스, 데이터베이스 또는 클라우드 공급자를 사용하는 명령에는 명시된 도구, 자격 증명 및 애플리케이션 소유의 스크립트가 필요합니다. 타입 검사가 프로덕션 배포나 복원 보장을 의미하지는 않으므로, 실제 대상 환경에서 각 레시피의 승인 검사를 실행하세요.

### 시작하기 {#getting-started}

1. 사용 사례에 맞는 **레시피를 선택**하세요.
2. `.xec/config.yaml`에 **구성을 복사**하세요.
3. 특정 요구 사항에 맞게 **스크립트를 조정**하세요.
4. 사용 예제에 표시된 대로 **명령을 실행**하세요.

## 🔍 알맞은 레시피 찾기 {#-finding-the-right-recipe}

### 사용 사례별 {#by-use-case}

**애플리케이션 배포:**
- 웹 애플리케이션 → [Node.js 배포](deployment/node-app-deploy.md)
- 정적 웹사이트 → [정적 사이트 배포](deployment/static-site-deploy.md)
- 컨테이너화된 앱 → [Docker 배포](deployment/docker-deploy.md)
- 마이크로서비스 → [Kubernetes 배포](deployment/k8s-deploy.md)

**인프라 관리:**
- 로그 관리 → [로그 수집](maintenance/log-aggregation.md)
- 데이터 보호 → [백업 및 복원](maintenance/backup-restore.md)
- 모니터링 → [상태 확인](maintenance/health-checks.md)
- SSL 인증서 → [인증서 갱신](maintenance/certificate-renewal.md)

**개발 워크플로:**
- 로컬 개발 → [핫 리로드](development/hot-reload.md)
- 데이터베이스 설정 → [데이터베이스 설정](development/database-setup.md)
- API 개발 → [API 모킹](development/api-mocking.md)
- 테스트 → [테스트 데이터 생성](development/test-data.md)

**CI/CD 자동화:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Jenkins 연동](integration/jenkins.md)
- AWS → [AWS 연동](integration/aws-integration.md)

### 기술별 {#by-technology}

**컨테이너 기술:**
- Docker → [Docker 배포](deployment/docker-deploy.md)
- Kubernetes → [Kubernetes 배포](deployment/k8s-deploy.md)
- Docker Compose → Docker 배포 레시피 참조

**클라우드 플랫폼:**
- AWS → [AWS 연동](integration/aws-integration.md), [정적 사이트 배포](deployment/static-site-deploy.md)
- Google Cloud → Kubernetes 및 Docker 레시피 참조
- Azure → AWS 패턴을 응용하여 적용 가능

**데이터베이스:**
- PostgreSQL → [백업 및 복원](maintenance/backup-restore.md)
- MySQL → [데이터베이스 설정](development/database-setup.md)
- MongoDB → [데이터베이스 설정](development/database-setup.md)
- Redis → [데이터베이스 설정](development/database-setup.md)

## 💡 공통 패턴 {#-common-patterns}

### 병렬 실행 {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### 오류 처리 {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### 진행 상황 추적 {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### 연결 재사용 {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 레시피 기여하기 {#-contributing-recipes}

여러분의 기여를 환영합니다! 새 레시피를 추가하려면:

1. **구조를 따르세요** - 기존 레시피를 템플릿으로 사용하세요.
2. **코드를 테스트하세요** - 모든 예제가 동작하는지 확인하세요.
3. **충분히 문서화하세요** - 필요한 모든 세부 정보를 포함하세요.
4. **구현을 참조하세요** - 실제 Xec 소스 파일에 연결하세요.
5. **PR을 제출하세요** - 사용 사례에 대한 설명을 포함하세요.

## 🔗 빠른 링크 {#-quick-links}

- [Xec Core 문서](../core/execution-engine/overview.md)
- [명령 레퍼런스](../commands/overview.md)
- [구성 가이드](../configuration/overview.md)
- [핵심 개념](../introduction/core-concepts.md)

## 📊 레시피 구성 {#-recipe-statistics}

이 쿡북은 레시피를 배포, 유지 관리, 개발 및 연동으로 분류합니다. 예제는 공유된 Xec 실행, 구성 및 생명 주기 API를 사용하며, 애플리케이션별 스키마와 서비스 정책은 명시적 입력으로 유지됩니다.

## 🚦 레시피 성숙도 {#-recipe-maturity}

실제 대상에 맞는 승인 기준을 선택하세요. 프로세스의 정상 종료, 건강한 컨테이너, 도달 가능한 HTTP 엔드포인트, 검증된 애플리케이션 데이터는 각각 별개의 보장 범위입니다. 자동화된 프로덕션 변경을 활성화하기 전에 선택한 레시피를 조정하고 테스트하세요. 변경되는 데이터와 서비스에 적합한 복구 경로를 항상 유지하세요.

## 🎓 학습 경로 {#-learning-path}

### 초급 {#beginner}
1. 로컬 개발을 위해 [핫 리로드](development/hot-reload.md)부터 시작하세요.
2. [정적 사이트 배포](deployment/static-site-deploy.md)를 학습하세요.
3. [GitHub Actions](integration/github-actions.md) 연동을 살펴보세요.

### 중급 {#intermediate}
1. [Node.js 배포](deployment/node-app-deploy.md)를 익히세요.
2. [로그 수집](maintenance/log-aggregation.md)을 구현하세요.
3. [백업 및 복원](maintenance/backup-restore.md)을 설정하세요.

### 고급 {#advanced}
1. [Docker](deployment/docker-deploy.md)로 배포하세요.
2. [Kubernetes](deployment/k8s-deploy.md)로 오케스트레이션하세요.
3. 완전한 CI/CD 파이프라인을 구축하세요.

## 🆘 도움 받기 {#-getting-help}

- **문서**: 각 레시피의 상세 문서를 확인하세요.
- **예제**: 각 레시피의 전체 예제를 살펴보세요.
- **문제 해결**: 각 레시피에는 문제 해결 섹션이 포함되어 있습니다.
- **지원**: 레시피와 관련된 문제가 있으면 이슈를 등록하세요.

---

*이 쿡북은 새로운 레시피와 개선 사항으로 지속적으로 업데이트됩니다. 모든 레시피는 현재 Xec 구현을 기준으로 테스트되며, 문서 정확성에 대한 엄격한 기준을 따릅니다.*
