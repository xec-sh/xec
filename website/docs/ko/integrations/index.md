---
title: "통합"
description: "CI/CD, 클라우드 제공업체 및 서드파티 도구와의 통합 가이드"
slug: "/ko/docs/integrations"
locale: "ko"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# 통합 {#integrations}

## 개요 {#overview}

개발자 머신에서 실행되는 하나의 [검증 작업](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)으로 시작하세요. 제공업체가 러너를 프로비저닝하고, 리비전을 체크아웃한 뒤, 잠긴(locked) 의존성을 설치합니다. 환경 변수나 배포 자격 증명을 추가하기 전에 먼저 그곳에서 동일한 작업을 실행해 보세요.

## CI/CD 플랫폼 {#cicd-platforms}

### 사용 가능한 통합 {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Xec를 활용한 GitHub Actions 워크플로우
- [GitLab CI](../recipes/integration/gitlab-ci.md) - GitLab CI/CD 파이프라인
- [Jenkins](../recipes/integration/jenkins.md) - Jenkins 파이프라인 통합
- [AWS 통합](../recipes/integration/aws-integration.md) - AWS 서비스 통합

일반적인 CI/CD 가이드는 다음을 참고하세요:
- [CI/CD 파이프라인 가이드](../guides/automation/ci-cd-pipelines.md) - Xec로 CI/CD 파이프라인 구축하기

## 컨테이너 및 오케스트레이션 플랫폼 {#container--orchestration-platforms}

### Docker {#docker}
- [Docker 대상](../targets/docker/overview.md) - Docker 대상 설정
- [Docker Compose](../targets/docker/compose-integration.md) - Docker Compose 통합
- [컨테이너 수명 주기](../targets/docker/container-lifecycle.md) - 컨테이너 관리
- [Docker 네트워킹](../targets/docker/networking.md) - 네트워크 구성
- [Docker 볼륨](../targets/docker/volume-management.md) - 볼륨 관리

### Kubernetes {#kubernetes}
- [Kubernetes 대상](../targets/kubernetes/overview.md) - K8s 대상 구성
- [파드 실행](../targets/kubernetes/pod-execution.md) - 파드 내부에서 명령 실행
- [포트 포워딩](../targets/kubernetes/port-forwarding.md) - 서비스 포워딩
- [로그 스트리밍](../targets/kubernetes/log-streaming.md) - 실시간 로그
- [다중 컨테이너 파드](../targets/kubernetes/multi-container.md) - 복잡한 파드 설정

## 개발 워크플로우 {#development-workflows}

### 배포 레시피 {#deployment-recipes}
- [Node.js 배포](../recipes/deployment/node-app-deploy.md) - Node.js 애플리케이션 배포
- [정적 사이트 배포](../recipes/deployment/static-site-deploy.md) - 정적 웹사이트 배포
- [Docker 배포](../recipes/deployment/docker-deploy.md) - 컨테이너 배포
- [Kubernetes 배포](../recipes/deployment/k8s-deploy.md) - K8s 배포 자동화

### 인프라 관리 {#infrastructure-management}
- [서버 관리](../guides/infrastructure/server-management.md) - 다중 서버 관리
- [컨테이너 오케스트레이션](../guides/infrastructure/container-orchestration.md) - Docker/K8s 워크플로우

## 빠른 통합 예제 {#quick-integration-examples}

### GitHub Actions {#github-actions}

[전체 워크플로우](../recipes/integration/github-actions.md#complete-cicd-workflow)를 사용하여 Node와 고정된 pnpm 바이너리를 설정하세요. 고정(frozen) 설치 이후 한 단계에서 검사를 실행합니다.

```yaml
- run: pnpm exec xec run ci
```

### Docker 통합 {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### AWS 통합 {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Kubernetes 배포 {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### GitLab CI 통합 {#gitlab-ci-integration}

[GitLab 레시피](../recipes/integration/gitlab-ci.md)는 npm을 사용합니다. 검증 작업에서 `npm ci`에 이어 `npx --no-install xec run ci`를 실행하세요. 환경 자격 증명은 별도의 보호된 작업에 보관하세요.

### Jenkins 파이프라인 {#jenkins-pipeline}

두 가지 [Jenkins 파이프라인 스타일](../recipes/integration/jenkins.md) 모두 체크아웃과 설치 이후 동일한 작업을 실행합니다. 에이전트 레이블을 사용해 런타임을 선택하고, 리포트를 처리하기 전에 작업의 종료 상태를 캡처하세요.

## 통합 패턴 {#integration-patterns}

### 웹훅 핸들러 {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### API 통합 {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Slack 알림 {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### 이벤트 기반 자동화 {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## 보안 고려 사항 {#security-considerations}

### 시크릿 관리 {#secret-management}

1. 버전 관리 시스템에 **시크릿을 절대 커밋하지 마세요**
2. **환경 변수**나 시크릿 관리 서비스를 사용하세요
3. **자격 증명을 정기적으로 교체(rotate)하세요**
4. **시크릿 범위를** 최소 필요 권한으로 제한하세요
5. 로깅을 통해 **시크릿 접근을 감사하세요**

안전한 자격 증명 처리는 다음을 참고하세요:
- [Secrets 명령어](../commands/built-in/secrets.md) - Xec로 시크릿 관리하기

### 네트워크 보안 {#network-security}

1. 비밀번호 대신 **SSH 키를 사용하세요**
2. 가능한 경우 **IP 화이트리스트를 적용하세요**
3. 프로덕션 접근에는 **VPN 또는 배스천 호스트를 사용하세요**
4. 모든 작업에 대해 **감사 로깅을 활성화하세요**
5. 모든 통신에 **TLS/SSL을 사용하세요**

## 성능 최적화 {#performance-optimization}

### 커넥션 풀링 {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

커넥션 풀링에 대한 자세한 내용은 다음을 참고하세요:
- [커넥션 풀링](../core/execution-engine/features/connection-pooling.md) - SSH 연결 관리

### 캐싱 전략 {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## 문제 해결 {#troubleshooting}

### 자주 발생하는 문제 {#common-issues}

1. **인증 실패** - 자격 증명과 권한을 확인하세요
2. **네트워크 타임아웃** - 타임아웃 값을 조정하고 연결 상태를 확인하세요
3. **속도 제한(Rate limiting)** - 백오프 및 재시도 로직을 구현하세요
4. **API 변경** - SDK와 통합을 최신 상태로 유지하세요
5. **리소스 제한** - 적절히 모니터링하고 확장하세요

### 디버깅 기법 {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## 관련 문서 {#related-documentation}

- [CI/CD 파이프라인](../guides/automation/ci-cd-pipelines.md) - CI/CD 모범 사례
- [API 레퍼런스](../api/index.md) - Core API 문서
- [구성](../configuration/overview.md) - 구성 가이드
- [레시피](../recipes/index.md) - 통합 예제
- [패턴](../patterns/index.md) - 공통 패턴과 모범 사례
