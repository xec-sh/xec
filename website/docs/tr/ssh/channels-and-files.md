---
title: "Kanallar ve dosyalar"
description: "Tür güvenli PTY'leri, SFTP akışlarını ve yönlendirmeyi açık sahiplik ve sınırlı temizleme ile kullanın."
slug: "/tr/docs/ssh/channels-and-files"
locale: "tr"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Kanallar ve dosyalar {#channels-and-files}

Komutlar, etkileşimli terminaller, dosya aktarımları ve yönlendirme tek bir SSH bağlantısı uygulamasını paylaşır. Kaynağın yaşam döngüsünü ona sahip olan geri çağrının içinde tutun veya döndürülen tutamacı açıkça elden çıkarın.

## Etkileşimli kanallar {#interactive-channels}

`withShell` geri çağrının yaşam süresi boyunca bir PTY'nin sahibi olur. Dönmeden önce uzak kanalın kapanmasını bekleyin. İstek zaman aşımı açılışı sınırlar; uygulama ise döndürülen kanalın kullanımını ayrı olarak sınırlar:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Başka bir sahibin kanala bir geri çağrının ötesinde ihtiyacı olduğunda `requestShell` kullanın. Kanal; stdout, stderr, yeniden boyutlandırma ve sinyal işlemlerine sahip tür güvenli bir çift yönlü (duplex) akıştır. Sinyal göndermek uzak bir eylem talep eder; iletimi veya sonlandırmayı kanıtlamaz. Yazmadan önce hata ve sonlandırma dinleyicilerini ekleyin. İstek sinyali açılışı durdurur; devirden sonra kanal sahibi devam eden yaşam süresini yönetmelidir. Örnekte aynı sinyal kapanışı beklemeyi sınırlar ve geri çağrı sonuçlandığında `withShell` kanalı yok eder.

Bir terminal uygulamasının eksiksiz bağlantı ve sabitlenmiş anahtar örneği için [etkileşimli SSH](../targets/ssh/interactive-shell.md) sayfasına bakın.

## SFTP akışları {#sftp-streams}

Okuma hatalarının, yazma hatalarının ve geri basıncın (backpressure) aynı sahibe ulaşması için Node akış bileşimini kullanın:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

Son tarih (deadline) toplam süreyi, SFTP hareketsizlik sınırı ise takılı kalan istekleri sınırlar. Normal alt akış geri basıncı bir ağ durması sayılmaz. Kesintiye uğramış bir indirme, yerel olarak kısmi bir dosya bırakabilir. Yayımlama için uygulama sahipliğinde geçici bir dosya yazın, doğrulayın ve ardından uygulamanın amaçlanan işleme (commit) operasyonunu gerçekleştirin.

`requestSFTP`, geri çağrı sahipliğinin uygun olmadığı durumlarda tür güvenli geri çağrı/akış arayüzünü sunar. Çağıran bu alt sistemi sonlandırmalı veya yok etmelidir. Oturum kapanışı bekleyen işlemleri sonuçlandırır; geç gelen geri çağrılar sahipliği yeniden canlandıramaz.

Küçük dosyalar için `sftp.readFile(path, options, callback)` varsayılan olarak en fazla 64 MiB toplar. `maxBytes` seçeneği 0 ile 1 GiB arasındaki tam sayıları kabul eder ve dosyayı açmadan önce kontrol edilir; sınır ihlali okumayı başarısız kılar ve sahip olunan tutamacı kapatır. Sınır, sunucunun iddia ettiği dosya boyutuna değil alınan baytlara uygulanır. Daha büyük dosyalar için akışları kullanın. Aktarım çalışan sayıları ve parça boyutları sınırlıdır; başarısız bir tutamaç işlemi yola karşı sessizce yeniden denenmez.

## Kolaylık aktarımları {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

Hem `putFile` hem de `getFile` **önce yerel yolu** alır. Tekil bir aktarımın son tarihini veya SFTP kabul sınırlarını denetlemek için bunu `withSFTP` içinde çağırın ve üçüncü argüman olarak o alt sistemi iletin. Dördüncü argüman alt sistem yaşam döngüsü seçeneklerini değil, aktarım seçeneklerini içerir. Aktarımlar dağıtım işlemleri, içerik doğrulaması veya geri alma sağlamaz. Başarılı bir yazma onayı, uzak dosya sistemi için bir kalıcılık garantisi değildir. Sunucu ve uygulama gerektirdiğinde desteklenen SFTP fsync uzantısını kullanın ve gerçek sonucunu inceleyin.

Dizin aktarım metotları boş dizinleri korur, sembolik bağlantıları veya özel dosyaları dolaşmaz ve yolları birleştirmeden önce güvenli olmayan uzak girdi adlarını reddeder. Gezinme varsayılan olarak en fazla 64 derinlik ve filtrelenmiş girdiler de dahil olmak üzere 10.000 girdi ile sınırlıdır; bunları dizin seçenekleri üzerinden yapılandırın. İndirmeler değiştirmeden önce her dosyayı özel olarak hazırlar, mevcut sembolik bağlantı hedeflerini reddeder ve gözlemlenen dizin kimliklerini kontrol eder. İşlem sırasında hedef yalnızca çağıranın sahipliğinde olmalıdır. Taşınabilir dosya sistemi API'leri bunu başka bir yerel yazıcı tarafından yapılan eşzamanlı üst dizin değişimine karşı güvenli hale getirmez; dizinin tamamı atomik bir işlem değildir.
`mkdir` SFTP kullanır; yedek olarak bir kabuk komutu oluşturmaz.

## Yönlendirme {#forwarding}

| API | Sahiplik |
| --- | --- |
| `forwardOut` | Çağıranın sahip olduğu giden bir TCP kanalı |
| `forwardOutStreamLocal` | Giden bir Unix soketi kanalı |
| `forwardIn` / `forwardInStreamLocal` | `dispose()` ve `closed` özelliklerine sahip onaylanmış bir uzak dinleyici |
| `SSHConnectionPool.tunnel` | Yerel bir dinleyici ve bağlantı kiralaması |
| `SSHConnectionPool.reverseTunnel` | Ayrılmış bir bağlantı ve uzak dinleyici sahipliği |

Her iki StreamLocal metodu da OpenSSH uyumlu bir eş gerektirir. Varsayılan sağlayıcı denetimiyle eşin OpenSSH 5 veya üzerini duyurması gerekir. Eş ayrıca Unix soketi yönlendirmesini desteklemeli ve sunucu yapılandırmasında buna izin vermelidir.

Komut otomasyonu için [Core'un hedefe bağlı tünelleme API'sini](../targets/ssh/tunneling.md) tercih edin. Bir havuzun doğrudan yönlendirme metotları açık bir bağlantı yapılandırması gerektirir.

Uzak dinleyici isteklerinin SSH yanıt FIFO'sunda uygulama istek kimliği yoktur. Bir ayırma onayının kaybedilmesi o bağlantıyı geçersiz kılar ve bilinmeyen bir sonuç bildirir; sessizce ikinci bir ayırma isteği göndermemelidir. Uzak bir dinleyiciyi kapatmak bağlantıyı çözme onayını bekler. Reddedilen veya zaman aşımına uğrayan bir çözme işlemi, uzlaştırma veya bilinçli bir yeniden deneme için sahipliği korur.

## Ayrıca bakınız {#see-also}

- [Bağlantılar ve arızalar](./connections.md)
- [Güven ve kriptografi](./security.md)
- [Core'da dosya işlemleri](../core/execution-engine/features/file-operations.md)
