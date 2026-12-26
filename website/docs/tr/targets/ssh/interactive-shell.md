---
sidebar_position: 8
title: "Etkileşimli SSH kabukları"
description: "İptal desteği ve sınırlı kabuk istekleriyle sabitlenmiş etkileşimli PTY'ler için mevcut Xec SSHClient bağlantısını kullanın."
slug: "/tr/docs/targets/ssh/interactive-shell"
locale: "tr"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Etkileşimli SSH kabukları {#interactive-ssh-shells}

Etkileşimli bir terminal oluştururken mevcut SSH uygulamasını doğrudan içe
aktarın:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Yayınlanan bu 0.13.0 paketi, Core'un SSH bağdaştırıcısı tarafından kullanılan
aynı istemci ve havuzun sahibidir. Herkese açık sınırı için
[kütüphane kılavuzuna](../../ssh/overview.md) bakın.

## Kimlik bilgilerini göndermeden önce konağı sabitleyin {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })`, kimlik
doğrulaması yapmadan bir SHA256 konak parmak izini gözlemler. Gözlemlenen değer,
bağımsız bir kaynakla karşılaştırılana kadar güvenilmezdir.
`sshHostFingerprint(rawPublicKey)` bir ikili ortak anahtardan aynı OpenSSH
biçimli parmak izini hesaplar; yetkili bir anahtar metin satırı önce base64'ten
çözülmelidir.

Önceden doğrulanmış bir parmak izini `connect` çağrısına sağlayın:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Bu örneği kullanmadan önce her iki yapılandırma değerini de zorunlu tutun.
Bir sabitleme (pin) olmadan istemci varsayılan olarak katı known-host
doğrulamasına geçer. `probeHostKey()` sonucunu bağımsız doğrulama olmadan
doğrudan güvenilir bir sabitlemeye atamayın.

Eşleşmeyen bir sabitleme, kimlik doğrulamadan önce `EHOSTKEY` ile başarısız
olur. `expectedHostFingerprint`, özel bir `hostVerifier` ile birleştirilemez;
ham anahtarı özetler (hash). Eski `hostHash` seçeneği reddedilir. Mevcut
bağdaştırıcı kullanıcıları `hostKeyChecking` ve `knownHostsPath` seçeneklerini
koruyabilir: güven politikası havuz anahtarına katılır ve yeniden bağlanmada
korunur.

## Yaşam döngüsü ve bayt işleme {#lifecycle-and-byte-handling}

`connect`, bağlantı kurulumu için bir iptal sinyali (`signal`) kabul eder.
`requestShell` kendi `{ timeoutMs, signal }` seçeneklerini kabul eder;
varsayılan zaman aşımı 15 saniyedir. Bir zaman aşımı, iptal veya kapalı
bağlantı isteği reddeder, dinleyicilerini kaldırır ve geç gelen bir kanalı
yok eder. Bu seçenekler kurulumu sınırlar; halihazırda kurulmuş bir kabuğun
yaşam döngüsünün sahibi çağırıcıdır.

`dispose()` zarif bağlantı kesme ister ve bir saniyelik bir geri dönüş
süresine sahiptir. `dispose(true)` bağlantıyı derhal yok eder. Sahip
ayrıldığında veya yetkisini kaybettiğinde her zaman elden çıkarın (`dispose`).
Bağlantı hatasından sonra etkileşimli komutlar otomatik olarak yeniden
oynatılmamalıdır.

Terminal çıktısını bir akış çözücüsüne (streaming decoder) veya terminal
emülatörüne ulaşana kadar bayt olarak tutun. Girdiyi kabul ederken kanalın
geri basıncını (backpressure) kullanın. Bu API'yi uzaktan sunan uygulamalar
ayrıca yetkilendirme, konak güveni depolaması, sahip başına oturum sınırları,
çıktı sınırları, bağlantı kesme zaman aşımları ve denetim (audit) uygulamalıdır.
Omnitron'un terminal servisi böyle bir tüketicidir; bu denetim düzlemi (control-plane)
kaygıları Xec'in aktarım uygulamasına ait değildir.
