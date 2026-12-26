---
sidebar_position: 3
title: "Ortamlar arası çalışma"
description: "Yerel, SSH, Docker ve Kubernetes hedefleri arasında türlendirilmiş adımları paylaşın"
slug: "/tr/docs/guides/infrastructure/multi-environment"
locale: "tr"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Ortamlar arası çalışma {#working-across-environments}

Xec yerel süreçler, SSH ana bilgisayarları, Docker kapsayıcıları ve Kubernetes pod'ları arasında tek bir komut arayüzü kullanır. Komut adımını paylaşın, ardından çağrı noktasında hedefini seçin. Örnekler, adlandırılmış ana bilgisayarların, kapsayıcıların ve pod'ların zaten var olduğunu ve çağrıcının bunlara erişimi olduğunu varsayar.

## Bir adım, bir motor alan bir işlevdir {#a-step-is-a-function-that-takes-an-engine}

Paylaşılan bir adım yalnızca çağrılabilir komut arayüzüne ihtiyaç duyar. Hedef bağlamları, SSH aktarımları veya Kubernetes günlükleri gibi ek işlemler sunar.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Tek bir adımı birçok hedefe karşı çalıştırma {#running-one-step-against-many-targets}

`parallel`, bildirilen eşzamanlılık sınırıyla tembel (lazy) komutları başlatır ve sonuçlarını bekler. Salt okunur bir filo yoklaması, her hedefi tek bir çalıştırmada inceleyebilir.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Varsayılan `stopOnError: false`, hem reddedilen komutları hem de döndürülen sıfır olmayan sonuçları toplar. `.nothrow()`, inceleme için başarısız bir komutun sonucunu korur.

### Hangi hedefin başarısız olduğunu adlandırma {#naming-which-target-failed}

`results`, girdi sırasını korur. Bir başarısızlık, bir çalıştırma sonucunu veya komut tamamlanmadan önce fırlatılan bir hatayı içerebilir.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### İlk hatalı hedefte durma {#stopping-at-the-first-bad-target}

Sıralı bir yayım için eşzamanlılık bir olacak şekilde `stopOnError` kullanın. Halihazırda başlamış komutların tamamlanmasına izin verilir. Sınırın ne zaman başlayacaklarını denetlemesi için girdi komutlarını tembel (lazy) tutun.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Kararsız bir adımı yeniden deneme {#retrying-a-flaky-step}

`retry`, komut sonuçlarını `isRetryable` kullanarak sınıflandırır. Bu örnek, seçili curl hataları için salt okunur bir hazırlık isteğini tekrarlar. Bilinmeyen bir uzak sonuca sahip bir SSH bağlantı kaybı, incelenmek üzere çağrıcıya iletilir.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Durum değiştiren işlemler için, yeniden çalıştırmaya karar vermeden önce önceki denemenin sonucunu ve eşgüçlülük (idempotency) sözleşmesini belirleyin.

## Birbirine bağımlı aşamalar {#stages-that-depend-on-each-other}

Kısa bir betik için `await`, sırayı açık hale getirir. SSH'nin herkese açık aktarım yöntemleri, hedef yapılandırmasını ve bağlantı yönetimini paylaşır.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Yeniden kullanılabilir derleme grafikleri için `dependsOn`, eşzamanlılık, matris ve önbellek yapılandırmasıyla Xec görevlerini kullanın. Uygulama dağıtımı için paylaşılan dağıtım işlemlerini kullanın ve uygulamanın sağlık ile geri alma prosedürlerini tanımlayın. [Görev yapılandırması](../../configuration/tasks/overview.md), [Dağıtım işlemleri](../../ops/deploy.md)

## Hedefler arasında yapılandırma paylaşma {#sharing-configuration-between-targets}

Yapılandırılmış bir hedefi bir kez oluşturun ve ona ihtiyaç duyan adımlara iletin.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()`, eşzamanlı görevleri dahil olmak üzere yapılandırmayı eşzamansız bir işleme kapsar.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Bunun size sağlamadıkları {#what-this-does-not-give-you}

Uygulamaya özgü kurtarma hâlâ bildirilen bir prosedür ve bir sağlık kontrolü gerektirir. Tamamlanan bir komut kendi çıkış durumunu kanıtlar. Bir yayımı kabul edilmiş olarak kaydetmeden önce dağıtılan sürümü ve hizmet durumunu doğrulayın. Kalıcı denetleyiciler, kendi uygulama kayıt defterlerine ve kurtarma politikalarına sahip olurken bu komut, görev ve dağıtım API'lerinin üzerine inşa edilebilir.
