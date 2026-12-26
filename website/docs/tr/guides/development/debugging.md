---
sidebar_position: 4
title: "Hata Ayıklama Teknikleri"
description: "Xec betikleri ve otomasyonu için gelişmiş hata ayıklama teknikleri"
slug: "/tr/docs/guides/development/debugging"
locale: "tr"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Hata Ayıklama Teknikleri {#debugging-techniques}

## Sorun {#problem}

Birden fazla ortamda (yerel, SSH, Docker, Kubernetes) dağıtık betiklerde hata ayıklamak zordur. Geleneksel hata ayıklayıcılar uzak yürütmeyle iyi çalışmaz ve neyin ters gittiğini anlamak için komut yürütme, ortam durumu ve hata yayılımı konusunda görünürlük gerekir.

## Önkoşullar {#prerequisites}

- Geliştirme bağımlılıklarıyla kurulmuş Xec CLI
- Node.js hata ayıklama araçları (`node --inspect`)
- Xec yürütme modelini anlama
- Hata ayıklama için Chrome DevTools veya VS Code

## Çözüm {#solution}

### Adım 1: Hata Ayıklama Modunu Etkinleştirin {#step-1-enable-debug-mode}

İncelediğiniz betik için CLI'ın ayrıntılı tanılamasını etkinleştirin.

```bash
xec --verbose run scripts/check.ts
```

Bir betik içinde komut düzeyinde çıktı almak için `$.verbose = true` ayarlayın. Xec'i çalıştıran Node işleminde hata ayıklamak için kurulu CLI giriş noktasında Node'un denetleyicisini (inspector) kullanın.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Hata ayıklayıcıyı geri döngü (loopback) denetleyici uç noktasına bağlayın ve betikte kesme noktaları (breakpoint) ayarlayın. Uzak bir denetleyiciye erişirken bir SSH tüneli kullanın.

### Adım 2: Komut Düzeyinde Hata Ayıklama {#step-2-command-level-debugging}

Tek tek komutlarda ayrıntılı çıktıyla hata ayıklayın:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Adım 3: Uzaktan Hata Ayıklama {#step-3-remote-debugging}

Uzak hedeflerde çalışan betiklerde hata ayıklayın:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Adım 4: Etkileşimli Hata Ayıklama {#step-4-interactive-debugging}

Geliştirme bağımlılığı olarak `tsx` kurulmuş bir proje için VS Code, genel Xec paketlerini içe aktaran bağımsız bir betiği başlatabilir. Enjekte edilmiş CLI genellerine de ihtiyaç duyan betikler için yukarıdaki CLI denetleyici komutunu kullanın.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Betiği kesme noktalarıyla hata ayıklayın:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Adım 5: Günlükleme ve İzleme {#step-5-logging-and-tracing}

Motorun yapılandırılmış olaylarına abone olun. Bu, çağrılabilir ve zincirlenebilir API'yi korur ve mevcut tanılama maskelemesini kullanır.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Adım 6: Hata Analizi {#step-6-error-analysis}

Sınıflandırılmış bir hatayı ve küçük bir işlem bağlamını koruyun. En üst düzey çağırıcı bu kaydı mevcut günlükçüsüne iletebilir ve çıkış durumunu ayarlayabilir.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## En İyi Uygulamalar {#best-practices}

1. **Yapılandırılmış Günlükleme Kullanın**
   - Makine tarafından ayrıştırma için JSON biçimi
   - Tutarlı günlük düzeyleri
   - Bağlamsal bilgiler

2. **Adım Adım Hata Ayıklayın**
   - Ayrıntılı çıktıyla başlayın
   - Hedefli hata ayıklama ekleyin
   - Etkileşimli hata ayıklayıcıyı en son kullanın

3. **Hata Ayıklama Bilgilerini Koruyun**
   - Komut çıktılarını kaydedin
   - Ortam durumunu yakalayın
   - Zamanlama bilgilerini günlükleyin

4. **Hata Ayıklama Betiklerini Test Edin**
   - Hata ayıklamaya özgü test senaryoları bulundurun
   - Hata işlemeyi doğrulayın
   - Günlük çıktı biçimini kontrol edin

5. **Hata Ayıklama Bayraklarını Belgeleyin**
   - Tüm hata ayıklama seçeneklerini listeleyin
   - Örnekler sağlayın
   - Çıktı biçimini açıklayın

## Yaygın Tuzaklar {#common-pitfalls}

1. **Üretimde Hata Ayıklama**
   - ❌ Hata ayıklama modunu etkin bırakmak
   - ✅ Ortama özgü hata ayıklama ayarları kullanın

2. **Günlüklerde Hassas Veriler**
   - ❌ Parolaları veya belirteçleri (token) günlüklemek
   - ✅ Hassas bilgileri temizleyin

3. **Performans Etkisi**
   - ❌ Döngüler içinde aşırı günlükleme
   - ✅ Koşullu günlükleme kullanın

4. **Kayıp Hata Ayıklama Çıktısı**
   - ❌ `stderr`'i yakalamamak
   - ✅ Tüm akışları uygun şekilde yönlendirin

## Sorun Giderme {#troubleshooting}

### Sorun: Hata Ayıklayıcı Bağlanmıyor {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Sorun: Eksik Yığın İzleri {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Sorun: Asenkron Hatalar Yakalanmıyor {#issue-async-errors-not-caught}
Hatalarının tek bir son işleyiciye ulaşması için betiğin giriş noktasını `await` ile bekleyin.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Sorun: Askıda Kalan veya Kontrolsüz Komutlar {#issue-hung-or-runaway-commands}

Komuta bir son süre (deadline) koyun ve sınıflandırılmış hatayı inceleyin. Sıfır olmayan bir çıkış ile zaman aşımı birbirinden ayrı sonuçlardır.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Sorun: Uzak Hata Ayıklama Bağlantısı Başarısız Oldu {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## İlgili Kılavuzlar {#related-guides}

- [Geliştirme Ortamları](./dev-environments.md) - Geliştirme ortamını kurma
- [Hata İşleme](../advanced/error-handling.md) - Sağlam hata işleme
- [Test Etme](../automation/testing.md) - Xec betiklerini test etme
