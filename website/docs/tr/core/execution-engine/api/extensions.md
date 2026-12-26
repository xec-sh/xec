---
title: "Xec'i Genişletme"
description: "Eklenti sistemi olmadan motoru bileştirme ve genişletme"
slug: "/tr/docs/core/execution-engine/api/extensions"
locale: "tr"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Xec'i Genişletme {#extending-xec}

Xec'in bir eklenti sistemi yoktur ve bu bilinçli bir tercihtir. `$` bir işlevdir
ve `$.with()` başka bir `$` döndürür; dolayısıyla TypeScript'te işlevleri ve
nesneleri zaten bileştirme biçimleriniz Xec'i genişletmenin yollarıdır. Hiçbir
şeyin kaydedilmesi gerekmez ve oluşturduğunuz hiçbir şey bir eklenti sözleşmesindeki
değişiklikten dolayı bozulmaz.

Bu sayfa var olan dört genişletme noktasını kapsar: yapılandırılmış motorlar,
sarmalayıcılar, olaylar ve süreç genelinde yapılandırma.

## Yapılandırılmış motorlar {#configured-engines}

`$.with(config)`, ayarlarınızı taşıyan yeni bir motor döndürür. Orijinaline
dokunulmaz; bu nedenle bir ön ayar, dışa aktarıp paylaşabileceğiniz sıradan bir
değerdir.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Ön ayarlar birleştirilebilir, çünkü `.with()` sonucunun da `.with()` yöntemi vardır:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

Aynı çağrı bir hedef de seçer; bir ön ayarın ortama özgü hale gelmesi bu şekilde
sağlanır:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Sarmalayıcılar {#wrappers}

Yapılandırma yerine davranış eklemek için `$` işlevini sarmalayın. Sıradan bir
işlev olduğundan, sarmalayıcısı da sıradan bir işlevdir.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Komut bazlı olmayan her şey için — bir dağıtım adımı, bir sağlık kontrolü, bir
sürüm yayını — bir motor alan sade bir async işlev yazın. Bu işlev hangi ortamı
aldığını bilmeden her ortama karşı çalışır:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Bu imza — bir motor al, bir sonuç döndür — genişletme modelinin tamamıdır. Bir
ortam için yazılan adımın başka bir ortamda değişmeden çalışmasının nedeni budur.

## Olaylar {#events}

Motor; komutlar, bağlantılar, aktarımlar ve önbelleğe alma için olaylar yayar.
Bunları günlükleme, metrikler ve denetim izleri için kullanın.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Hassas değerler bir olay yayımlanmadan önce maskelenir; böylece günlüğe yazan bir
dinleyici komutta geçen bir parolayı sızdıramaz.

### Olay adları {#event-names}

| Grup | Olaylar |
|---|---|
| Komutlar | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Dosyalar | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Bağlantılar | `connection:open`, `connection:close` |
| Önbellek | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Yeniden denemeler | `retry:attempt`, `retry:success`, `retry:failed` |
| Geçici dosyalar | `temp:create`, `temp:cleanup` |

### Kalıplar ve filtreler {#patterns-and-filters}

`onFiltered` bir `*` joker karakteri ve dinleyicinin çalışıp çalışmayacağına
karar veren isteğe bağlı bir doğrulama işlevi kabul eder.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Dinleyiciler her olay için güçlü tiplenmiştir; böylece `command:complete`
olayındaki `event.duration` ile `ssh:connect` olayındaki `event.host` alanlarının
ikisi de derleme zamanında denetlenir.

## Süreç genelinde yapılandırma {#process-wide-configuration}

`configure()`, varsayılan `$` için varsayılanları ayarlar. Başlangıçta bir kez
çağırın.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Mümkün olan yerlerde `$.with()` yöntemini tercih edin. `configure()` genel bir
değeri değiştirir; bu yüzden bir programın kendi giriş noktası için doğrudur ama
bir kütüphane için yanlıştır.

Programın tamamı yerine yalnızca bir bölümü için yapılandırmayı değiştirmek
amacıyla, değişikliği eşzamanlı görevler arasında bile kendi kapsamıyla
sınırlandıran `within()` işlevini kullanın:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Özel bağdaştırıcılar {#custom-adapters}

`$.registerAdapter(name, adapter)` mevcuttur, ancak `BaseAdapter` genel API'nin
bir parçası değildir; bu nedenle şu anda bu paketin dışında bir bağdaştırıcı
yazılamaz. Xec'in desteklemediği bir ortama ulaşmasına ihtiyacınız varsa bunu
dolanmak yerine bir sorun kaydı açın — yeni bir ortam çekirdek sözleşmede
yapılan bir değişikliktir ve bu şekilde gözden geçirilmelidir.

Xec'in bugün bağdaştırıcısına sahip olmadığı bir şeyi çalıştırmak için, aracın
kendi CLI'ını [Sarmalayıcılar](#wrappers) altında gösterildiği gibi bir motor
alan bir işlev içine sarın. Bu, ortamın yerelmiş gibi davranmasını sağlamadan
çağrı noktasını tekdüze tutar.
