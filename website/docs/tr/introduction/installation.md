---
title: "Kurulum"
description: "Tekrarlanabilir bir proje CLI'ı kurun veya Xec kütüphanelerini doğrudan kullanın"
slug: "/tr/docs/introduction/installation"
locale: "tr"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Kurulum {#installation}

Paylaşılan bir depo için CLI'ı tam sürüm geliştirme bağımlılığı olarak kurun ve
paket yöneticisi kilit dosyasını (lockfile) işleyin. Böylece mühendisler, CI ve
ajanlar aynı yayınlanmış sürümü kullanır. Genel (global) kurulum ise anlık
terminal çalışmaları için kullanışlıdır.

## Sistem gereksinimleri {#system-requirements}

- **CLI, Node.js 22.18.0 veya daha yeni bir sürüm gerektirir**. Core ve SSH
  Node.js 20.19.0 veya üzerini gerektirir; diğer kütüphane alt sınırları kendi
  bildirimlerindedir; bir kütüphaneyi içe aktarmak CLI gereksinimini düşürmez.
- Linux, macOS ve Windows desteklenen hedeflerdir. Mevcut ana birim testi iş
  akışı Linux ve Windows üzerinde çalışır; bu, her CI çalıştırmasında her yerel
  hedefin her işletim sisteminde test edildiği iddiası değildir.
- npm veya pnpm kullanın. Katkı sağlanan bir çalışma kopyası `packageManager`
  alanındaki sürümü kullanır.
- SSH, erişilebilir bir sunucu, kimlik bilgileri ve bir ana bilgisayar anahtarı
  politikası gerektirir. `@xec-sh/ssh` paketi, sistem OpenSSH istemcisi olmadan
  bağlantıları yönetir.
- Docker işlemleri erişilebilir bir Docker arka plan programı (daemon) ve Docker
  CLI gerektirir. Kubernetes işlemleri `kubectl`, bir bağlam (context) ve uygun
  küme izinleri gerektirir.

CLI, TypeScript dosyalarını doğrudan yükler; çalıştırmak için genel bir `tsx`
veya `ts-node` kurulumu gerekmez. Yürütme, tip denetimi değildir: projenizin
TypeScript denetimini ayrı olarak çalıştırın.

## Proje kurulumu {#project-installation}

`package.json` dosyasını içeren dizinde başlayın. Yeni bir proje için
`npm init -y` ile oluşturun. Paket yöneticiniz için uygun yapılandırmayı seçin.

Omnitron kayıt defteri `@xec-sh/*`, `@kysera/*` ve `@omnitron-dev/*`
paketlerini sunar ve herkese açık üçüncü taraf bağımlılıkları vekil olarak iletir.
Paket üst verilerini okuyabilir ve arşivleri hesap veya belirteç (token) olmadan
indirebilirsiniz.

Projeniz özel paketler de kullanıyorsa, varsayılanı değiştirmeden önce bunların
kapsamlarını yetkili bir kayıt defterine atanmış durumda tutun.

npm için, projenin `.npmrc` dosyasında varsayılan kayıt defterini ve üç kapsamı
ayarlayın.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

pnpm 12 için, bu girdiyi proje kökündeki `pnpm-workspace.yaml` dosyasına
birleştirin. `"@"` girdisi diğer bağımlılıklar için varsayılan kayıt defterini
seçer.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Belirteç içermeyen proje yapılandırmasını bildirim (manifest) ve kilit dosyanızla
birlikte işleyin. CI'da da aynı dosyaları kullanın.

Bu örnekler CLI'ı Xec 0.13.10 sürümüne sabitler. Projenizin bağımlılık
politikasına uygun yayınlanmış bir sürüm seçin. Bunu npm ile yerel olarak kurun.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Veya pnpm 12 kullanın.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Kurulumu yeniden oluşturmak için `npm ci` veya `pnpm install --frozen-lockfile`
komutunu kullanın.

[Katalog denetimini](../guides/automation/first-automation.md) tanımladıktan
sonra, mevcut bir `npm run check` giriş noktasını koruyabilirsiniz. Yerel
çalıştırılabilir dosya paket betikleri içinde zaten `PATH` üzerindedir.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Görevin test çalıştırıcısını doğrudan çağırmasını sağlayın. Bu görevin içinde
`npm run check` çağırmak onu yeniden başlatacaktır. Her çağırıcı zaten
`xec run check` kullanıyorsa takma adı atlayın. Yapılandırılmış görevleri
keşfetmek için `pnpm exec xec inspect tasks`, yerleşik ve proje komutları için
`pnpm exec xec --help` kullanın.

[Kilitli pnpm ile CI](../recipes/integration/github-actions.md#xec-action-setup)
için `package.json` dosyasında `"pnpm@12.31.0"` gibi tam bir `packageManager`
alanı da işleyin. Bu işlemi çalıştırıcılarda kullanmadan önce `pnpm-lock.yaml`
içindeki ilgili paket yöneticisi girdisini ve platform arşiv karma değerlerini
gözden geçirin.

## Kütüphane kurulumu {#package-overview}

Kütüphaneler için aynı [proje kayıt defteri ayarlarını](#project-installation)
kullanın. Yalnızca uygulamanızın kullandığı paketleri kurun.

| Paket | Sorumluluk |
| --- | --- |
| `@xec-sh/core` | Yerel, SSH, Docker ve Kubernetes komut yürütme |
| `@xec-sh/ssh` | SSH bağlantıları, kanallar, SFTP ve yönlendirme |
| `@xec-sh/linux-fs` | Atomik üzerine yazmasız dosya yayını ve Linux ağaç doğrulaması |
| `@xec-sh/ops` | Yapılandırma, görevler, boru hatları, iş akışları ve sürüm yayınları |
| `@xec-sh/loader` | Betik/modül yükleme ve çalışma zamanı yardımcıları |
| `@xec-sh/kit` | Terminal istemleri, ilerleme ve biçimlendirme |
| `@xec-sh/testing` | Tek kullanımlık test düzenekleri ve Vitest entegrasyonu |
| `@xec-sh/cli` | `xec` çalıştırılabilir dosyası ve proje komutu keşfi |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Bir ESM projesi (`package.json` içinde `"type": "module"`) için `inspect.js`
oluşturun:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

Kütüphane, CLI betik globallerini enjekte etmez. Uygulamanız tarafından
kullanılan API'leri içe aktarın. Test yardımcıları uyumlu bir Vitest kurulumu
gerektirir; eklemeden önce o paketin beyan edilen eş bağımlılıklarına (peer
dependencies) başvurun.

## Genel kurulum {#global-installation-recommended}

Genel npm kurulumları projenin `.npmrc` dosyasını yok sayar. Diğer projeler için
varsayılanı değiştirmeden bu komut için kayıt defterini ayarlayın.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Genel olarak kurulmuş bir CLI, bir projenin sabitlenmiş CLI'ından farklı
olabilir. Tekrarlanabilirlik önemli olduğunda bir proje içinde `npm exec -- xec`
veya `pnpm exec xec` kullanın.

## Platform davranışı {#platform-specific-setup}

Yürütme API'si paylaşılsa da kabuk sözdizimi kendiliğinden taşınabilir değildir.
Örneğin, Windows `cmd.exe` kabuğu `&&` operatörünü destekler ancak POSIX
`$NAME` genişletmesi yerine `%NAME%` kullanır. POSIX araçları Windows'ta
otomatik olarak kurulu değildir. Taşınabilir dosya işlemleri için Node.js
API'lerini kullanın veya varlığı ortam sözleşmenizin parçası olduğunda bir
kabuğu açıkça seçin. Bkz. [taşınabilir betikler](./portable-scripts.md).

## Konteyner kurulumu {#docker-installation}

CLI gereksinimini karşılayan bir Node imajı kullanın. Bu örnek, `@xec-sh/cli`
paketini zaten sabitlemiş bir proje kilit dosyasını, bir `inspect.ts` dosyasını
ve yalnızca yukarıda gösterilen herkese açık kayıt defteri ayarlarını içeren bir
proje `.npmrc` dosyasını varsayar.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Kullanıcı profillerini ve kimlik bilgilerini derleme bağlamının (build context)
dışında tutun. Ayrı bir özel bağımlılık kimlik bilgisi gerektiriyorsa, kurulum
adımı için özel bir BuildKit gizli bilgisi bağlayın.

Bir konteyner kendiliğinden Docker daemon veya küme erişimi kazanmaz. Bu
yetkileri yalnızca iş akışı gerektirdiğinde verin.

## Katkı kurulumu {#development-installation}

Xec çalışma kopyası kendi
[kayıt defteri yapılandırmasını](https://github.com/xec-sh/xec/blob/main/README.md#private-packages)
zaten içerir. Kaynağı kimlik bilgisi olmadan yerel olarak kurabilir ve
doğrulayabilirsiniz. Yayınlama işlemi bir
[yayıncı rolü](../ops/release.md#private-registry) gerektirir.

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Kit için Bun kurun. Tam çalışma alanı derlemeleri ayrıca Linux yardımcılarını
derlemek için Zig 0.15.2 gerektirir. Geliştirme deposu kendi `.xec` proje
komutları için yayınlanmış bir Xec sürümünü sabitler. Aday paketleri derlemek
geliştirilmekte olan ürünü test eder; yayınlanmış CLI'ın depoyu yönetmesi için
bir ön koşul değildir. Odaklı denetimler için deponun güncel
[katkı rehberini](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
izleyin.

## Doğrulama ve sorun giderme {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Herkese açık bir kurulum kimlik bilgisi isterse veya başka bir kayıt defteriyle
iletişim kurarsa, kapsam geçersiz kılmalarını, ortam ayarlarını ve kilit
dosyasındaki mutlak arşiv URL'lerini inceleyin. Kaydedilmiş bir kullanıcı
oturumu da eski kimlik bilgilerini gönderebilir. Temiz bir kullanıcı profili
deneyin. Aşağıdaki komut hiçbir şey kurmadan kullanılabilir sürümleri listeler.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

pnpm yeni bir sürümü yayın tarihi nedeniyle engellerse, projenizin sürüm yaşı
politikasına uyana kadar bekleyin. Bütünlük denetimlerini etkin tutun.

Başlatma başarısız olursa Node sürümünü, çözümlenen çalıştırılabilir dosyayı ve
yerel bağımlılıkların kilit dosyasından kurulup kurulmadığını denetleyin. Eksik
bir proje modülü o projeye kurulmalıdır; her önbelleği temizlemek veya genel bir
dönüştürücü (transpiler) eklemek bağımlılık bildirimini onarmaz.

Genel bir kurulum yükseltilmiş ayrıcalıklar gerektiriyorsa, bir proje kurulumunu
veya kullanıcıya ait bir kurulum dizinine sahip bir Node sürüm yöneticisini tercih
edin.

## Güncelleme ve kaldırma {#updating-xec}

Bilinçli olarak güncelleyin, kilit dosyasını gözden geçirin ve etkilenen proje
denetimlerini çalıştırın:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

`0.13.10` yerine benimsemeyi amaçladığınız sürümü yazın. Yalnızca projenizin
gerçekten kullandığı paketleri güncelleyin. Kaldırmak için
`npm uninstall @xec-sh/cli` veya `npm uninstall --global @xec-sh/cli` komutunu
kullanın; bunları bağımsız olarak kaldırmayı amaçlamadığınız sürece proje
yapılandırmasını ve operasyonel verileri koruyun.

## Ayrıca bakınız {#see-also}

- [Hızlı başlangıç](./quick-start.md): eksiksiz bir ilk iş akışı.
- [Paket ekosistemi](./ecosystem.md): paket sınırları ve giriş noktaları.
- [Yapılandırma sorun giderme](../configuration/advanced/troubleshooting.md).
