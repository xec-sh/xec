---
title: "静态站点部署"
description: "发布已准备好的静态站点并验证其实际提供服务的源站"
slug: "/zh/docs/recipes/deployment/static-site-deploy"
locale: "zh"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# 静态站点部署 {#static-site-deployment}

## 问题 {#problem}

发布一个已知的静态构建产物，同时不丢失上一版本，也不将上传成功误认为新内容已经正式对外提供服务。

## 解决方案 {#solution}

构建一次，保留输出产物与发布标识，然后使用托管服务商的部署路径。Xec 负责编排该路径并检查其结果。缓存失效和源站切换属于各自独立的操作。

## 快速示例 {#quick-example}

以下示例将准备好的构建产物暂存到不可变的 S3 前缀下。它刻意不删除当前站点或更改其源站：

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

`verify:site-artifact` 是项目用来检查 `dist/` 是否属于该提交的校验。请在脚本外部配置 AWS 凭据。

## 完整部署方案 {#complete-deployment-recipes}

### 配置 {#configuration}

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

将构建与上传保持分离，这样重试时才不会静默重建出不同的产物。

### 多平台部署脚本 {#multi-platform-deployment-script}

使用经过审查的单一服务商入口点，而不是自行发明一套通用的源站切换实现。这些项目脚本实现了指定主机的部署与恢复契约：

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

对于 S3，项目控制存储桶前缀和 CDN 源站；对于 Nginx，项目控制不可变目录和服务选择器。`site:verify` 必须拉取公共源站并比对预期的发布标记。请保留上一个选择器与产物；代码回滚并不会自动回滚外部数据。

### 带优化的 CDN 部署 {#cdn-deployment-with-optimization}

在源站成功切换之后，仅使所选缓存策略所需的路径失效，并等待该失效操作完成：

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

[AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) 确认的是缓存失效是否完成，而不是应用程序是否正确。之后请拉取并验证公开的发布版本。

## SSL 证书管理 {#ssl-certificate-management}

请使用托管服务商的证书生命周期管理，或对显式管理的主机使用[证书续期方案](../maintenance/certificate-renewal.md)。切勿生成会静默禁用证书校验或替换其他站点监听器的 Nginx 配置。

## 性能优化 {#performance-optimization}

让站点的打包工具负责压缩、内容哈希和 source map。按照经过审查的缓存策略上传不可变资产，并保持 HTML 与发布元数据可重新验证。除非构建工具同步更新了引用，否则切勿在生成引用之后再重命名或 gzip 压缩文件。

## 使用示例 {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

在激活前，请使用实际准备好的提交并实现所命名的服务商钩子。

## 最佳实践 {#best-practices}

检查相对资源路径、重定向、片段锚点以及生产环境基础 URL。保留上一个已验收的产物。通过真实的公共源站同时验证 HTML 与代表性资源，包括缓存响应头。

## 故障排查 {#troubleshooting}

### 缓存问题 {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

在再次使缓存失效之前，请先检查源站选择情况。

### CORS 错误 {#cors-errors}

仅配置应用程序所需的源（origin）、方法和请求头。CORS 是浏览器策略；它不能对私有存储桶进行访问认证，也不能替代文件鉴权检查。

## 相关主题 {#related-topics}

- [Docker 部署](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [证书续期](../maintenance/certificate-renewal.md)
