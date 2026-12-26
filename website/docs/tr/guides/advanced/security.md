---
sidebar_position: 3
title: "Güvenlik En İyi Uygulamaları"
description: "Xec kimlik bilgilerini, komut sınırlarını ve doğrulanmış uzak hedefleri kullanın"
slug: "/tr/docs/guides/advanced/security"
locale: "tr"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Güvenlik En İyi Uygulamaları {#security-best-practices}

## Sorun {#problem}

Otomasyon, onu çalıştıran hesabın yetkisini taşır. Her komutu amaçlanan hedefe bağlayın, uygulama girdilerini doğrulayın ve kimlik bilgilerini yalnızca ihtiyaç duyan işlemle sınırlandırın.

## Ön Koşullar {#prerequisites}

- Xec CLI ve herkese açık paketleri
- İşlemin gerektirdiği izinlere sahip bir hesap
- Uzak hedefler için bağımsız olarak doğrulanmış SSH ana bilgisayar kimlikleri
- Ortam için yapılandırılmış bir kimlik bilgisi sağlayıcısı

## Çözüm {#solution}

### Komut tanılamaları {#command-diagnostics}

Xec; komut hatalarında, yakalanan çıktılarda ve olaylarda tanınan kimlik bilgisi biçimlerini maskeler. Çalışma zamanı gizli bilgilerini bir komutta veya çıktısında görünmeden önce kaydedin. Değeri almak için mevcut gizli bilgi yöneticisini (secret manager) kullanın.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Varsayılan ortam sağlayıcısı bu anahtar için `SECRET_SERVICE_PASSWORD` değişkenini okur. Tanılama sansürlemesi (redaction) kayıtlı değeri kapsar. Süreç belleğine, ortam değişkenlerine ve harici programlara erişimi ayrı olarak kısıtlayın.

### Adım 1: Güvenli Kimlik Bilgisi Yönetimi {#step-1-secure-credential-management}

`SecretManager` paylaşılan sağlayıcı sözleşmesini sunar. Uygulanan sağlayıcı türleri `env`, `local` ve `git` şeklindedir. Birini açıkça yapılandırın ve eksik bir kimlik bilgisinin işlem başlamadan önce hata vermesini sağlayın. Ortam sağlayıcısı değerleri geçerli süreç için saklar. Kaynağı bir CI gizli bilgi deposu veya operatörün onaylı kimlik bilgisi ortamı olabilir.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Burada belirteç (token) Docker'a standart girdi üzerinden ulaşır. Kayıt defteri (registry) hesabını ihtiyaç duyduğu depolar ve işlemlerle sınırlandırın. Yerel ve Git sağlayıcı depolamalarının kendi anahtar ve erişim gereksinimleri vardır. [Gizli bilgi sağlayıcısı yapılandırması](../../ops/secrets.md)

### Adım 2: Girdi Doğrulama ve Temizleme {#step-2-input-validation-and-sanitization}

Komutları uygulamanın sahip olduğu işlemler arasından seçin. Girdiyi bağımsız değişken olarak geçirin ve desteklendiği yerlerde çalıştırılabilir dosyanın seçenek sonlandırıcısını (`--`) kullanın. `shell: false` yerel bağımsız değişken vektörünü korur.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Kabuk komutları için etiketli enterpolasyon, değerleri hedef kabuk için kaçış karakterleriyle güvenli hale getirir. Betik, kabuk sözdiziminin ve çalıştırılabilir dosya adının sahibidir.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Bir dizinle sınırlı dosya erişimi için gerçek yolu çözümleyin ve kapsama durumunu doğrulayın. Aşağıdaki okuma işlemi, başka bir aktörün kontrolden sonra yolları değiştirememesi için dizinin ve üst dizinlerinin güvenilir bir hesaba ait olmasını gerektirir.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Komut zaman aşımları ve çıktı sınırları kaynak kullanımını sınırlar. Bunlar sürecin izinleri dahilinde çalışır. Güvenilmeyen programları çalıştırırken bir işletim sistemi korumalı alanı (sandbox), kapsayıcı politikası veya özel bir hesap kullanın.

### Adım 3: Güvenli SSH ve Uzak Bağlantılar {#step-3-secure-ssh-and-remote-connections}

Bağımsız olarak doğrulanmış bir kimlikten doldurulmuş bir `known_hosts` dosyası kullanın. Xec'in katı modu bilinmeyen veya değişmiş anahtarları reddeder.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Bir ana bilgisayar anahtarı değişikliği, sunucunun güvenilir yönetim kanalı üzerinden doğrulama gerektirir. `ssh-keyscan` aday bir anahtar toplayabilir, ancak çıktısını bağımsız doğrulama olmadan kabul etmek test edilen ağ yoluna güvenmek anlamına gelir. Özel bir dağıtım anahtarı kullanın ve uzak hesabın ayrıcalıklarını kısıtlayın.

### Adım 4: Güvenli Dosya İşlemleri {#step-4-secure-file-operations}

Geçici kimlik bilgilerini özel bir dizin içinde oluşturun, yalnızca yeni oluşturma (exclusive creation) kullanın ve temizliği `await` ile bekleyin. Bu örnek yapay bir kimlik bilgisini yalnızca kendi yeni dizinine yazar.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Gösterilen izinler POSIX dosya sistemleri için geçerlidir. Windows üzerinde eşdeğer ACL'leri yapılandırın. Bir dosyayı silmek dizin girdisini serbest bırakır. Anlık görüntüler, yedeklemeler ve depolama aygıtları tarafından saklanan kopyalar için beklemede şifreleme (encryption at rest) ve anahtar yaşam döngüsü politikaları koruma sağlar.

### Adım 5: Denetim Günlükleme ve İzleme {#step-5-audit-logging-and-monitoring}

Motor olaylarına abone olun ve küçük, açık bir şema kaydedin. Çekirdek komut olaylarını maskeler. Uygulama tarafından eklenen bağlam, kimlik bilgileri veya tüm ortamlar yerine tanımlayıcıları ve sonuçları içermelidir.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Bu kayıtları ortamın günlükleme hizmetine iletin ve saklama, erişim denetimleri ve teslim izleme ayarlarını yapılandırın.

## En İyi Uygulamalar {#best-practices}

- Uzak hedefi, ana bilgisayar kimliğini ve dağıtım yapıtını sabitleyin.
- Gizli değerleri paylaşılan sağlayıcıda ve sansürleme akışında tutun.
- Otomasyona yalnızca gerekli kapsama sahip özel kimlik bilgileri verin.
- Hedef program desteklediğinde kimlik bilgileri için standart girdiyi kullanın.
- Bir komut durumu değiştiremeden önce yolları ve işlem adlarını doğrulayın.
- Süreç sonlanmasını `await` ile bekleyin ve uygulamanın ortaya çıkan durumunu doğrulayın.

## Yaygın Tuzaklar {#common-pitfalls}

Bir komut engelleme listesi (blocklist) alternatif sözdizimini ve çalıştırılabilir dosyaları açık bırakır. İzin verilen işlemi tanımlayın ve bağımsız değişkenlerini doğrulayın. Rastgele kodlar için izolasyonu işletim sistemi veya kapsayıcı sınırında zorunlu kılın.

Bir aktarım zaman aşımı, uzak bir değişikliğin sonucunu bilinmez bırakabilir. Yeniden denemeye karar vermeden önce uygulamanın kalıcı durumunu inceleyin. [Hata yönetimi](./error-handling.md)

## Sorun Giderme {#troubleshooting}

### Sorun: İzin Reddedildi Hataları {#issue-permission-denied-errors}

Değiştirmeden önce amaçlanan hesabı ve dosya izinlerini inceleyin.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Sahip olunan bir POSIX dağıtım anahtarı için olağan izinler `.ssh` üzerinde `0700` ve özel anahtar üzerinde `0600` şeklindedir. Yalnızca amaçlanan dosyaları ayarlayın.

### Sorun: SSH Anahtar Kimlik Doğrulaması Başarısız Oluyor {#issue-ssh-key-authentication-failing}

Anahtar yolunu, uzak kullanıcı adını ve doğrulanmış ana bilgisayar girdisini kontrol edin. Sunucunun erişim politikasında aynı hesabı ve anahtarı kullanın.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Sorun: Gizli Bilgi Bulunamadı {#issue-secret-not-found}

Değeri yazdırmadan varlığını test edin.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Bu sağlayıcı `SECRET_REGISTRY_TOKEN` kullanır. Kimlik bilgisi başka bir önek veya sağlayıcı altında saklandığında sağlayıcı yapılandırmasını inceleyin.

### Sorun: Denetim Günlüğü Çok Büyüyor {#issue-audit-log-growing-too-large}

Günlük toplayıcıda döndürme (rotation) ve saklama ayarlarını yapılandırın. Yerel kayıtları kullanımdan kaldırmadan önce teslimatı doğrulayın ve dağıtım kurtarma için gereken kayıtları koruyun.

## İlgili Kılavuzlar {#related-guides}

- [Gizli bilgi sağlayıcıları](../../ops/secrets.md)
- [Hata yönetimi](./error-handling.md)
- [Sunucu yönetimi](../infrastructure/server-management.md)
