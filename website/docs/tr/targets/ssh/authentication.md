---
sidebar_position: 2
title: "SSH Kimlik Doğrulama"
description: "Paylaşılan Xec SSH bağlantı sözleşmesi aracılığıyla anahtarları, aracıları, parolaları ve katı ana bilgisayar güvenini yapılandırın."
slug: "/tr/docs/targets/ssh/authentication"
locale: "tr"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# SSH Kimlik Doğrulama {#ssh-authentication}

## Genel Bakış {#overview}

Xec'in yayımlanan 0.13.0 API'si `@xec-sh/ssh` içinden tek bir `SSHConnectionConfig` kullanır. Core bu bağlantı politikasını `$.ssh(...)` içinde kabul eder. Kimlik doğrulama; özel anahtar içeriği veya yolu, parola, aracı (agent) ya da keyboard-interactive işleyicisi kullanabilir. Ana bilgisayar kimlik doğrulaması ayrı bir gereksinimdir ve varsayılan olarak katı known-host doğrulamasını kullanır.

## Özel Anahtar Kimlik Doğrulaması {#private-key-authentication}

`privateKey` anahtarı içerirken `privateKeyPath` bir dosyayı adlandırır. İkisini birden değil, bu alanlardan birini sağlayın. Dosya sistemi API'leri `~` işaretini genişletmez; ev dizinine göreli mutlak bir yol oluşturun:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

OpenSSH kapsayıcıları ve şifrelenmemiş PEM anahtarları doğrulama ve kimlik doğrulama için aynı kod çözücüyü kullanır. Şifrelenmiş PEM/PKCS8 yerel ayrıştırmadan önce reddedilir; bunun yerine sınırlı bir şifreli OpenSSH anahtarı veya bir SSH aracısı kullanın. Desteklenen algoritmalar ve boyut/iş sınırları [güven ve kriptografi](../../ssh/security.md#keys-and-signing) bölümünde belgelenmiştir. PuTTY PPK ve eski DSA anahtarları reddedilir.

### Kullanmadan Önce Bir Anahtarı Doğrulama {#validating-a-key-before-use}

Bir ayarlar formu veya sağlama aracı bağlanmadan önce bir kontrole ihtiyaç duyduğunda SSH paketini kullanın. Doğrulama, bir ana bilgisayarın kimliğini doğrulamaz veya bir anahtarın kullanımına izin vermez.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` ve `validatePublicKey` eşzamansızdır ve gerçek anahtar materyalinin kodunu çözer. `validateSSHOptions` bağlantı girdilerini ve açık bir kimlik doğrulama yönteminin varlığını denetler. Kimlik doğrulama bir anahtarı bir kez ayrıştırır; havuz, onu aktarıma teslim etmeden önce ayrı olarak tekrar ayrıştırmaz.

İzin denetimi kriptografik doğrulamadan bağımsızdır. POSIX denetimleri grup/diğer erişimlerini reddeder ve sahip tarafından okunabilir sıradan bir dosya gerektirir. Windows ACL koruması platforma uygun bir denetim gerektirir ve POSIX yardımcısı tarafından desteklenmiyor olarak raporlanır.

## Parola Kimlik Doğrulaması {#password-authentication}

Hedefi oluşturmadan önce kimlik bilgisini isteyin ve onu komut argümanlarından ve tanılamalardan uzak tutun:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Bir aracı için soket yolunu veya türlendirilmiş bir `SSHAgent` uygulamasını sağlayın. Bir aracıyı yönlendirmek uzak tarafa onun imzalama yeteneğine erişim verir; `agentForward` seçeneğini yalnızca hedeflenen bir uç için etkinleştirin. `authHandler` açık bir kimlik doğrulama sırasını denetler; `tryKeyboard` ve `onKeyboardInteractive` etkileşimli sorgulamaları işler.

## Ana Bilgisayar Anahtarı Doğrulaması {#host-key-verification}

| Yapılandırma | Etki |
| --- | --- |
| `hostKeyChecking: 'strict'` | Varsayılan: bilinmeyen, değişmiş veya iptal edilmiş bir anahtarı reddet |
| `hostKeyChecking: 'accept-new'` | Bilinmeyen bir anahtarı açıkça kaydet; değişiklikleri ve iptali reddet |
| `hostKeyChecking: 'off'` | Ana bilgisayar kimlik doğrulamasını açıkça devre dışı bırak |
| `expectedHostFingerprint` | Bağımsız olarak doğrulanmış bir SHA256 parmak izi gerektir |
| `hostVerifier` | Uygulama tarafından sağlanan ham anahtar mantıksal/Promise doğrulayıcısı uygula |

Açık bir güven dosyası için `knownHostsPath` ayarlayın; aksi takdirde istemci `~/.ssh/known_hosts` kullanır. Bir sabitleme (pin) ile özel bir doğrulayıcıyı birleştirmeyin. Eski `hostHash` seçeneği reddedilir. Algoritma kısıtlamaları desteklenir ancak çalışma zamanının veya paket politikasının desteklemediği algoritmaları etkinleştiremez.

Bir kimlik doğrulama veya ana bilgisayar anahtarı reddi otomatik olarak yeniden denenmez. `probeHostKey` aracılığıyla gözlemlenen yeni bir anahtar, bağımsız olarak doğrulanana kadar hâlâ güvenilmezdir. İlk kullanımda yazma kurtarma ve iptal davranışı için [ana bilgisayar güveni](../../ssh/security.md#host-trust) bölümüne bakın.

## Güvenlik En İyi Uygulamaları {#security-best-practices}

Üretim bağlantılarından önce ana bilgisayar güvenini sağlayın. Özel anahtarları ve parolaları uygun bir kimlik bilgisi sağlayıcısında saklayın. Gereken en az yetkiye sahip bir aracıyı veya anahtarı tercih edin. Uzak işlem özel bir kimlik bilgisi kullanabildiğinde bir aracıyı yönlendirmekten kaçının.

Anahtar döndürme, havuzun kimlik doğrulama kimliğini değiştirir. Ana bilgisayar güveni, önbelleğe alınmış bir bağlantı tekrar ödünç verilmeden önce yeniden denetlenir, ancak etkin oturumlar bir dosya düzenlemesiyle uzaktan iptal edilmez. Bu oturumları uygulamanın yetkilendirme politikasına göre sonlandırın.

SSH oturum açma ve sudo ayrı sınırlardır: sudo kimlik bilgisi teslimi [sudo güvenliği](./sudo-security.md) bölümünde açıklanmıştır.

## İlgili Belgeler {#related-documentation}

- [SSH kütüphanesi](../../ssh/overview.md)
- [Bağlantı yapılandırması](./connection-config.md)
- [Etkileşimli kabuklar ve ana bilgisayar sabitlemeleri](./interactive-shell.md)
- [Güven ve kriptografi](../../ssh/security.md)
