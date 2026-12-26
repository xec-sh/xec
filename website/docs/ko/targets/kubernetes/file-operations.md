---
sidebar_position: 6
title: "파일 작업"
description: "kubectl cp를 사용한 로컬 파일 시스템과 Kubernetes 파드 간의 파일 전송"
slug: "/ko/docs/targets/kubernetes/file-operations"
locale: "ko"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# 파일 작업 {#file-operations}

파일 전송은 파드 핸들을 통해 양방향 모두 `kubectl cp`로 실행됩니다.

## 파드로 복사 / 파드에서 복사 {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

두 메서드 모두 디렉터리 경로를 허용합니다. 대상 컨테이너 내부에 `tar`가 있으면 `kubectl cp`가 재귀적으로 복사합니다(`kubectl exec`를 통해 tar 아카이브를 스트리밍하는 방식으로 복사합니다):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

범용 교차 대상 인터페이스를 사용하면 파드 핸들 없이도 동일한 `kubectl cp`에 접근할 수 있습니다. `$.k8s(pod).transfer.upload(local, remote)`와 `.download(remote, local)`은 대상의 네임스페이스, 컨테이너 및 클러스터 컨텍스트를 그대로 전달하며, 동일한 호출이 `$.ssh(...)` 및 `$.docker(...)` 엔진에서도 동작합니다. [K8s 어댑터](../../core/execution-engine/adapters/k8s-adapter.md) 페이지를 참고하세요.

## 특정 컨테이너로 복사하기 {#copying-to-a-specific-container}

`copyTo`/`copyFrom`은 세 번째 인자로 `container`를 받습니다. Xec은 이 값을 별도의 `kubectl cp -c` 옵션으로 전달하며, 파일 이름의 일부로 섞이지 않습니다. 파드 핸들은 양방향 전송 모두에서 설정된 네임스페이스, 컨텍스트 및 kubeconfig를 유지합니다.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

파드 핸들이 필요하지 않은 경우 저수준 어댑터도 동일한 작업을 제공합니다:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## 설정 배포 {#configuration-deployment}

`copyTo`/`copyFrom`/`exec`/`nothrow`만 사용하는 전형적인 백업 후 배포 및 검증 시퀀스입니다:

```typescript
async function deployConfig(podName: string, configDir: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(podName);
  const backupDir = `./backup/${Date.now()}`;

  await pod.copyFrom('/app/config/', `${backupDir}/`);
  await pod.copyTo(`${configDir}/`, '/app/config/');

  const validation = await pod.exec`/app/bin/validate-config`.nothrow();
  if (!validation.ok) {
    await pod.copyTo(`${backupDir}/`, '/app/config/'); // roll back
    throw new Error(`Configuration validation failed: ${validation.stderr}`);
  }
}
```

## 로그 및 백업 수집 {#log-and-backup-collection}

```typescript
async function collectLogs(podName: string, remoteFiles: string[], localDir: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(podName);

  for (const remote of remoteFiles) {
    await pod.copyFrom(remote, `${localDir}/${remote.split('/').pop()}`);
  }
}

async function backupDatabase(dbPod: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(dbPod);
  const remoteFile = `/tmp/backup-${Date.now()}.sql`;

  await pod.exec`pg_dump myapp > ${remoteFile}`;
  await pod.copyFrom(remoteFile, `./backups/${remoteFile.split('/').pop()}`);
  await pod.exec`rm ${remoteFile}`;
}
```

## 오류 처리 및 재시도 {#error-handling-and-retries}

```typescript
import type { K8sPod } from '@xec-sh/core';

async function robustCopy(
  pod: K8sPod,
  localPath: string,
  remotePath: string,
  direction: 'to' | 'from',
  retries = 3
) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      if (direction === 'to') await pod.copyTo(localPath, remotePath);
      else await pod.copyFrom(remotePath, localPath);
      return;
    } catch (error) {
      if (attempt === retries) throw error;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}
```

## 무결성 검증 {#integrity-verification}

```typescript
import type { K8sPod } from '@xec-sh/core';

async function verifiedCopyTo(pod: K8sPod, localPath: string, remotePath: string) {
  const localHash = (await $`md5sum ${localPath}`.text()).split(' ')[0];

  await pod.copyTo(localPath, remotePath);

  const remoteHash = (await pod.exec`md5sum ${remotePath}`.text()).split(' ')[0];

  if (localHash !== remoteHash) {
    throw new Error(`Integrity check failed: ${localHash} != ${remoteHash}`);
  }
}
```

## 권한 {#permissions}

`copyTo`/`copyFrom`은 `kubectl cp` 자체가 유지하는 것 이상의 권한 메타데이터를 보존하지 않습니다. 권한이 중요하다면 이후에 명시적으로 권한을 설정하세요:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## 성능 참고 사항 {#performance-notes}

- 작은 파일이 많으면 `kubectl cp` 속도가 느려집니다(호출마다 tar 스트림이 하나씩 열립니다). 대신 로컬에서 아카이브로 묶은 뒤 단일 아카이브를 복사하고 파드 내부에서 압축을 해제하세요:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- 무조건 덮어쓰기보다는 (위의 무결성 검증 예시처럼) 체크섬을 먼저 비교해 불필요한 복사를 건너뛰세요.
- 매우 큰 파일에는 `kubectl cp` 대신 볼륨 마운트나 오브젝트 스토리지를 사용하는 것이 좋습니다.
