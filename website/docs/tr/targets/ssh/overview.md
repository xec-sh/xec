---
sidebar_position: 1
title: "SSH Hedefine Genel Bakış"
description: "Bağlantı havuzlama, sudo ve tünelleme ile SSH üzerinden uzaktan komut yürütme"
slug: "/tr/docs/targets/ssh/overview"
locale: "tr"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# SSH Hedefine Genel Bakış {#ssh-target-overview}

## Genel Bakış {#overview}

SSH hedefleri; Xec'in bağlantı havuzu, ana bilgisayar doğrulama, komut yaşam döngüsü, SFTP ve port yönlendirme API'leri aracılığıyla uzak ana bilgisayarlarda komutlar çalıştırır. Yayımlanan 0.13.0 bağdaştırıcısı, bağlantıları ve protokol yaşam sürelerini [SSH kütüphanesine](../../ssh/overview.md) devreder. Gönderimden önce oluşan bir bağlantı hatası yeniden denenebilir; kaybolan bir komut yanıtı ise güvenli şekilde yeniden oynatılamaz. Bkz. [SSH güvenilirliği ve sahipliği](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Hedef Yapılandırması {#target-configuration}

`.xec/config.yaml` içinde tanımlanan hedefler, CLI (`xec on`, `xec in`, betiklerde `$target`) tarafından tam olarak şu alanlara çözümlenir — bir hedefin YAML tanımındaki başka hiçbir şey bağlantıya iletilmez:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Bağlantı havuzlama, sudo ve SFTP eşzamanlılığı hedef başına YAML ayarları değildir — süreç genelindeki bağdaştırıcı yapılandırmalarıdır. Bkz. [Bağlantı Yapılandırması](./connection-config.md).

## Komut Yürütme {#command-execution}

`$.ssh(target)` çağrılabilir bir bağlam döndürür. Bunu bir şablon değişmeziyle (template literal) çağırmak SSH üzerinden yürütme yapar; komutu yapılandırmak için çağırmadan önce yöntemleri zincirleyin:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Bunların her biri yeni bir bağlam döndürür, bu yüzden birleştirilebilirler: `$.ssh(target).cd('/app').timeout('30s')`. Zaman aşımı milisaniye veya bir süre dizesi alır.

Hedef bağlamları etiketli komut yürütmeyi ve akıcı komut yapılandırmasını paylaşır. Bir adımın yalnızca komut yürütmeye ihtiyacı olduğunda komut işlevini kabul edin:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Bunun üzerine bir SSH bağlamı yalnızca SSH'ın sunabileceği özellikleri ekler: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` ve `.downloadDirectory()`. Bunlar `.with()` çağrısından sonra da korunur; böylece bir hedefi yapılandırmak onu seçme nedeninizi kaybettirmez.

### Akış {#streaming}

Bağlamı çağırmanın döndürdüğü nesne normal bir `ProcessPromise` nesnesidir:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Dosya Aktarımı {#file-transfer}

SFTP işlemleri ayrı bir istemci değil, SSH bağlamı üzerindeki yöntemlerdir:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Dizin aktarımları boş dizinleri korur ve bir `validate` geri çağırımı hariç tutmadıkça gizli dosyaları da içerir. Sembolik bağlantılar ve özel dosyalar gezilmez veya kopyalanmaz. SFTP bağdaştırıcı genelinde devre dışı bırakılabilir (`sftp: { enabled: false }`); bkz. [Bağlantı Yapılandırması](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

`sudo.enabled` ayarının etkinleştirilmesi tüm komutu `sudo` (veya `sudo -u <user>`) içine sarar — yazdığınız komutun kendisi `sudo` ile başlamamalıdır. Parola yöntemleri ve gerçek güvenlik özellikleri için bkz. [Güvenli Sudo Parola İşleme](./sudo-security.md).

## Port Yönlendirme {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Dinamik (SOCKS) yönlendirme ve atlama ana bilgisayarı (jump-host) zincirleme yoktur — desteklenen iki tünel türünün gerçekte ne yaptığını görmek için bkz. [Tünelleme](./tunneling.md).

## Hata Yönetimi {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Bağdaştırıcı tarafından fırlatılan her hata `ExecutionError` sınıfını genişletir; bu sınıf kararlı bir `.kind` (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) ve bir `.recoverable` alıcısı (getter) taşır — sürümler arasında değişen `.message` yerine `.kind` üzerinde dallanın. `error.code` bir işletim sistemi errno değeri değil, `'CONNECTION_FAILED'` gibi sabit bir dizedir; errno (`ECONNREFUSED`, vb.) `ConnectionError` için `error.originalError` üzerindedir.

Tamamlanması doğrulanamayan bir komut `kind: 'outcome-unknown'` ve `recoverable: false` ile başarısız olur. Xec bunu `.retry()` üzerinden bile yeniden oynatmaz. Açık bir yeniden denemeden önce uzak etkiyi doğrulayın. İptal ve kanal kapatma, ayrılmış (detached) uzak süreçlerin sonlandırıldığını kanıtlamaz.

## Olaylar {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Diğer gerçek olaylar: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` ile bağdaştırıcıdan bağımsız `connection:open` / `connection:close`.

## Etkileşimli terminaller {#interactive-terminals}

[Etkileşimli PTY kabukları](./interactive-shell.md), bağımsız olarak doğrulanmış ana bilgisayar sabitlemeleri (pins), iptal edilebilir kurulum ve sınırlı kabuk istekleri için `@xec-sh/ssh` üzerinden mevcut `SSHClient` sınıfını kullanın.

## İlgili Dokümantasyon {#related-documentation}

- [Kimlik Doğrulama](./authentication.md) - parola ve özel anahtar kimlik doğrulaması, ana bilgisayar anahtarı doğrulama
- [Bağlantı Yapılandırması](./connection-config.md) - havuzlama, zaman aşımları ve bağdaştırıcı genelindeki ayarlar
- [Tünelleme](./tunneling.md) - yerel ve ters port yönlendirme
- [Toplu İşlemler](./batch-operations.md) - birden fazla ana bilgisayarda komut çalıştırma
- [Güvenli Sudo Parola İşleme](./sudo-security.md) - sudo parola iletim yöntemleri
- [SSH Bağdaştırıcısı API](../../core/execution-engine/adapters/ssh-adapter.md) - API referansı
