---
title: "SSH kütüphanesi"
description: "Xec komut yürütmeden bağımsız olarak tiplenmiş bağlantılar, kanallar, SFTP ve yönlendirme için @xec-sh/ssh kullanın."
slug: "/tr/docs/ssh/overview"
locale: "tr"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# SSH kütüphanesi {#ssh-library}

`@xec-sh/ssh`, Xec Core tarafından kullanılan bağlantı ve protokol katmanıdır.
Bir terminal, dosya yöneticisi, aktarım servisi veya SSH kanallarına doğrudan
sahip olması gereken başka bir uygulama oluştururken bunu kullanın. Komut
otomasyonu için [SSH hedefleri](../targets/ssh/overview.md) sayfasını kullanın:
Core; argüman kaçışı, çalışma dizinleri, ortam değişkenleri, sudo politikası
ve ortak yürütme sonuçları ekler.

**Kullanılabilirlik:** `@xec-sh/ssh`, Xec 0.13.0 sürümünden itibaren
yayınlanmaktadır. Bu kılavuzu kullanırken bu sürümü veya daha yenisini
sabitleyin. Xec 0.12.0, SSH paketini içermez.

## Tek bir bağlantıyla başlayın {#start-with-one-connection}

Aşağıdaki örnek, soketi önceden yapılandırılmış bir aracı (agent) kullanır.
Önce `~/.ssh/known_hosts` içinde bağımsız olarak doğrulanmış bir sunucu
anahtarı sağlayın.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec`, uzak sunucu tarafından yorumlanan eksiksiz bir komut dizesi kabul
eder. Bu dizeye eklenen rastgele metinleri kaçış işleminden geçirmez. Dinamik
argümanlar için Core'un etiketli şablonlarını tercih edin. Döndürülen çıktı
boşlukları korur. Uzak bir sıfır dışı çıkış bir sonuçtur; tamamlanma onayının
kaybolması ise açık bir bilinmeyen-sonuç hatasıyla reddeder.

## Sahiplenen API'yi seçin {#choose-the-owning-api}

| İhtiyaç | Herkese açık giriş noktası |
| --- | --- |
| Tırnaklanmış argümanlar ve ortak sonuçlarla komut çalıştırma | `@xec-sh/core` içinden `$` |
| Bir bağlantıya ve kanallarına sahip olma | `@xec-sh/ssh` içinden `SSHClient` |
| Kimliği doğrulanmış bağlantıları sınırlı kapasiteyle paylaşma | `SSHConnectionPool` |
| Bağlanmadan anahtarları denetleme | `SSHKeyValidator` |
| Açık konak güvenini inceleme veya sürdürme | `KnownHostsVerifier` ve `sshHostFingerprint` |
| Uygulama kontrollü imzalama uygulama | `SSHAgent` |
| Dağıtım ve kurtarılabilir iş akışlarını orkestre etme | `@xec-sh/ops` |

Paket; kimlik doğrulama, konak güveni, çoğullama (multiplexing), kanal
sınırları, SFTP, yönlendirme ve aktarım temizliğini yönetir. Core ikinci bir
havuz veya protokol sarmalayıcısı tutmak yerine bu uygulamayı tüketir. Protokol
iç yapılarının herkese açık paket dışa aktarımı yoktur.

## Çalışma zamanı sözleşmesi {#runtime-contract}

Node.js alt sınırı 20.19.0'dır. Uygulama ESM ve standart `node:crypto`,
`node:net`, `node:fs` ve `node:stream` API'lerini kullanır. C++ eklentisi,
NAN bağımlılığı, WASM kriptosu veya kurulum zamanı derlemesi içermez.

Bun ve Deno, kendi Node uyumluluk API'lerini kullanır ve tüketilen sürüm için
birlikte çalışabilirlik niteliği gerektirir. Algoritma kullanılabilirliği bir
sürüm numarasından çıkarılmaz, gerçek çalışma zamanı yeteneklerinden algılanır.
Eksik bir yetenek o algoritmayı müzakereden çıkarır; yerine daha zayıf bir
karşılık seçmez.

Bu bir istemci kütüphanesidir. Bir SSH sunucusu sunmaz, OpenSSH'ın
yapılandırma dosyası yorumlayıcısını yeniden üretmez veya bir tarayıcı SSH
aktarımı uygulamaz. Özel uygulama testleri, her işletim sisteminin veya
sunucunun sertifikasyonu değildir.

## Ayrıca bakınız {#see-also}

- [Bağlantılar ve hatalar](./connections.md)
- [Kanallar ve dosyalar](./channels-and-files.md)
- [Güven ve kriptografi](./security.md)
- [ssh2 ile karşılaştırma ve geçiş](./comparison.md)
