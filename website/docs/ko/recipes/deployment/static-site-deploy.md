---
title: "정적 사이트 배포"
description: "준비된 정적 사이트를 게시하고 실제 서비스 원본을 검증하기"
slug: "/ko/docs/recipes/deployment/static-site-deploy"
locale: "ko"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# 정적 사이트 배포 {#static-site-deployment}

## 문제 {#problem}

이전 릴리스를 잃거나 업로드 성공을 새 콘텐츠 제공으로 혼동하지 않으면서 알려진 정적 아티팩트를 게시합니다.

## 해결 방법 {#solution}

한 번 빌드하고 출력과 릴리스 식별자를 유지한 다음 호스팅 공급자의 배포 경로를 사용하세요. Xec은 해당 경로를 오케스트레이션하고 그 결과를 확인합니다. 캐시 무효화와 원본(origin) 활성화는 별도의 작업입니다.

## 빠른 예제 {#quick-example}

이 예제는 준비된 빌드를 불변(immutable) S3 접두사에 스테이징합니다. 의도적으로 현재 사이트를 삭제하거나 원본을 변경하지 않습니다:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact`는 `dist/`가 해당 커밋에 속하는지 확인하는 프로젝트의 검사입니다. 스크립트 외부에서 AWS 자격 증명을 구성하세요.

## 전체 배포 레시피 {#complete-deployment-recipes}

### 구성 {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

재시도 시 다른 아티팩트가 조용히 다시 빌드되지 않도록 빌드와 업로드를 구분하여 유지하세요.

### 다중 플랫폼 배포 스크립트 {#multi-platform-deployment-script}

범용 원본 전환 구현을 직접 만드는 대신 검토된 공급자 진입점 하나를 사용하세요. 이러한 프로젝트 스크립트는 지정된 호스트의 배포 및 복구 계약을 구현합니다:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

S3의 경우 프로젝트가 버킷 접두사와 CDN 원본을 제어합니다. Nginx의 경우 불변 디렉터리와 서비스 선택기(selector)를 제어합니다. `site:verify`는 공개 원본을 가져와 예상 릴리스 마커를 비교해야 합니다. 이전 선택기와 아티팩트를 유지하세요. 코드 롤백이 외부 데이터를 롤백하지는 않습니다.

### 최적화된 CDN 배포 {#cdn-deployment-with-optimization}

원본이 성공적으로 전환된 후 선택한 캐시 정책에 필요한 경로만 무효화하고 해당 무효화가 완료될 때까지 기다립니다:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

[AWS 무효화 대기자(waiter)](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html)는 애플리케이션의 정확성이 아니라 무효화 완료만 확인합니다. 이후 공개 릴리스를 가져와 검증하세요.

## SSL 인증서 관리 {#ssl-certificate-management}

호스팅 공급자의 인증서 수명 주기를 사용하거나, 명시적으로 관리되는 호스트의 경우 [인증서 갱신 레시피](../maintenance/certificate-renewal.md)를 사용하세요. 인증서 검증을 조용히 비활성화하거나 다른 사이트의 리스너를 교체하는 Nginx 구성을 생성하지 마세요.

## 성능 최적화 {#performance-optimization}

압축, 콘텐츠 해시 및 소스 맵은 사이트의 번들러가 담당하도록 하세요. 검토된 캐시 정책과 함께 불변 자산을 업로드하고 HTML/릴리스 메타데이터는 재검증 가능하게 유지하세요. 빌드 도구가 참조도 함께 업데이트하지 않는 한 참조를 생성한 후 파일 이름을 바꾸거나 gzip으로 압축하지 마세요.

## 사용 예제 {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

실제 준비된 커밋을 사용하고 활성화 전에 명명된 공급자 훅을 구현하세요.

## 모범 사례 {#best-practices}

상대 자산 경로, 리디렉션, 프래그먼트 앵커 및 프로덕션 기본 URL을 확인하세요. 이전에 승인된 아티팩트를 유지하세요. 캐시 헤더를 포함하여 실제 공개 원본을 통해 HTML과 대표적인 자산을 모두 검증하세요.

## 문제 해결 {#troubleshooting}

### 캐시 문제 {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

캐시를 다시 무효화하기 전에 원본 선택을 검사하세요.

### CORS 오류 {#cors-errors}

애플리케이션에 필요한 원본, 메서드 및 헤더만 구성하세요. CORS는 브라우저 정책이므로 프라이빗 버킷에 대한 액세스를 인증하거나 파일 권한 부여 검사를 대체하지 않습니다.

## 관련 주제 {#related-topics}

- [Docker 배포](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [인증서 갱신](../maintenance/certificate-renewal.md)
