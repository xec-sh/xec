---
sidebar_position: 1
title: "Yerel Hedef Genel Bakış"
description: "Yerel komut yürütme ve kabuk ortamı yönetimi"
slug: "/tr/docs/targets/local/overview"
locale: "tr"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Yerel Hedef Genel Bakış {#local-target-overview}

Yerel hedefler, Node, Bun ve Deno tarafından desteklenen `node:child_process` API'si aracılığıyla komutları doğrudan betiği yürüten makinede çalıştırır. Varsayılan hedeftir — kullanmak için yapılandırma gerekmez.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Hedef yapılandırması {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Tüm alanlar isteğe bağlıdır; `local` ayrıca `timeout`, `encoding`, `maxBuffer` ve `throwOnNonZeroExit` kabul eder. `shell` bir mantıksal değer veya tek bir yürütülebilir dosyanın yolunu alır — fazladan argüman taşıyamaz (bkz. [Kabuk Yapılandırması](./shell-config.md)).

## Yürütme modeli {#execution-model}

`LocalAdapter`, Node, Bun ve Deno genelinde tek bir süreç uygulaması kullanır. Betiği o yürütülebilir dosya ile başlatarak çalışma zamanını seçin. Xec 0.12 `preferBun` ve `forceImplementation` seçeneklerini kaldırır; ayrı Bun yolu tam iptal ve çıktı sözleşmesini uygulamıyordu.

İşletim sistemi düzeyindeki seçenekler motor oluşturulurken yapılandırılır:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` ve `gid` Unix üzerinde uygulanır. İptal, süreç ağacı sonlandırma, çıktı sınırları ve tamamlanma desteklenen her çalışma zamanında aynı yaşam döngüsünü kullanır. Tamamlanmış bir yerel iptal, yerel çıkış kodundan veya sinyalden bağımsız olarak `aborted: true` bildirir.

## Ortam değişkenleri {#environment-variables}

Komutlar `process.env` öğesini devralır; `env` olarak geçirilen her şey anahtar bazında en üste katmanlanır — bir komutu tamamen boş bir ortamla çalıştırmanın bir yolu yoktur.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Çalışma dizini {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Çıktıyı okuma {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Doğrudan bekleyen komutta kullanılabilen kolaylık okuyucuları:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

İkili çıktı, yeniden kodlanmış bir dize yerine yazılan tam baytları döndüren beklenen sonucun `.buffer()` metodunu gerektirir:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Uzun süren bir komutu çalışırken satır satır akışa alın:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Başka bir komuta veya bir akışa yönlendirin (pipe):

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Girdi sağlayın:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Canlı süreç erişimi {#live-process-access}

`` $`cmd` `` tembeldir (lazy) — bekletilene, başlatılana veya aşağıdaki canlı erişimcilerden biri okunana kadar hiçbir şey çalışmaz.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

POSIX üzerinde bir komut varsayılan olarak kendi süreç grubunda çalışır (geçersiz kılınmadıkça `detached: true`) ve `.kill()` o gruba ek olarak ondan kaçan herhangi bir alt öğeye de sinyal gönderir — `sh -c 'node server.js'` gibi bir kabuk sarmalayıcısı başlattığı şeyi sahipsiz bırakamaz.

## Zaman aşımları {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Komutlar varsayılan olarak 30 saniye sonra zaman aşımına uğrar. Bir zaman aşımı `TimeoutError` ile reddeder ve yukarıda gösterildiği gibi oluşturma sırasında ayarlanan bağdaştırıcının `killSignal` (varsayılan `SIGTERM`) sinyalini kullanarak süreç ağacını sonlandırır.

## Hatalar {#errors}

Sıfır olmayan bir çıkış kodu varsayılan olarak `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`) fırlatır. `.nothrow()` ile komut bazında bundan vazgeçin:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Çıkış kodu anlamları ve yaygın başarısızlıklar için [Sorun Giderme](./troubleshooting.md) sayfasına bakın.

## İlgili Belgeler {#related-documentation}

- [Kabuk Yapılandırması](./shell-config.md) - kabuk seçimi, alıntılama, lehçeler
- [Yerel Sorun Giderme](./troubleshooting.md) - yaygın sorunlar ve çözümler
- [Yürütme Motoru](../../core/execution-engine/overview.md) - çekirdek yürütme mimarisi
- [Yerel Bağdaştırıcı API](../../core/execution-engine/adapters/local-adapter.md) - API referansı
