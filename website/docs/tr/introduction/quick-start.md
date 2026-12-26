---
sidebar_position: 2
sidebar_label: "Hızlı Başlangıç"
title: "Hızlı Başlangıç"
description: "Bir betik çalıştırın, bir görev tanımlayın, yapılandırmayı inceleyin ve bir hedef seçin"
slug: "/tr/docs/introduction/quick-start"
locale: "tr"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Hızlı Başlangıç {#quick-start}

Node.js 22.18.0 veya daha yenisini kullanın. Tek bir mevcut komut için Xec'i kurun ve doğrudan [görev örneğine](#project-configuration) geçin. Aşağıdaki betik bir argümanın nasıl okunacağını ve bir komutun çıktısının nasıl işleneceğini gösterir.

## Projenize kurun {#installation}

npm veya pnpm 12 için [proje kayıt defterini](./installation.md#project-installation) ayarlayın. Herkese açık kurulumlar belirteç (token) gerektirmez. npm komutlarını `package.json` dosyasını içeren dizinde çalıştırın.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Proje kayıt defteri ayarlarını, bildirimi ve kilit dosyasını commit edin. Aşağıdaki örnekler yerel CLI'ı çalıştırmak için `npx xec` kullanır. pnpm ile `pnpm exec xec` kullanın.

## Bir betik çalıştırın {#execute-a-script}

`inspect.ts` oluşturun:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec `$`, `args` ve belgelenmiş diğer betik genel değişkenlerini sağlar. Tür başvurusu bir düzenleyicinin bunları anlamasına yardımcı olur; Xec'i başlatmaz. Bunun yerine mevcut bir uygulamanın içinde kod çalıştırıyorsanız, `$` simgesini `@xec-sh/core` paketinden açıkça içe aktarın.

Bir iş akışı veri ayrıştırma, türlendirilmiş girdiler, dallanma veya `try`/`finally` gerektirdiğinde TypeScript kullanın. Xec tarafından yüklenen bir dosya CLI sürecinin ayrıcalıklarıyla çalışır; korumalı alana (sandbox) alınmaz.

## Tekrarlanan işlere bir ad verin {#project-configuration}

`.xec/config.yaml` oluşturun:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` ve `check` bu projeye aittir. `xec run` bunları çalıştıran yerleşik komuttur. Selamlama bir kabuk komutunun parçası olmak yerine bir ortam değişkeni üzerinden iletilir. Xec 0.13.10 ayrıca desteklenen YAML komut ikamelerini Core'un argüman kaçışından geçirir. Yazılan yapılandırmayı güvenilir tutun: düz komutları ve betikleri yürütülebilir koddur.

## Bir hedef seçin {#working-with-different-environments}

Mevcut bir SSH sunucusu için aynı yapılandırmayı şununla genişletin:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Katı (strict) modu kullanmadan önce SSH güven prosedürünüz aracılığıyla sunucunun ana makine anahtarını doğrulayın ve kaydedin. Ardından şunu çalıştırın:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Mevcut bir Docker kapsayıcısı veya Kubernetes podu için karşılık gelen yerleşik komutlar şunlardır:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Son iki komut eşleşen hedef tanımları ve çalışan kaynaklar gerektirir. Xec, yalnızca adı komut satırında geçtiği için bir hedefte uygulama oluşturmaz veya Node kurmaz.

## Sonuçları açıkça yönetin {#error-handling}

Bir Xec betiğinde:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Komutlar normalde sıfır olmayan bir çıkışta reddeder. `.nothrow()` tamamlanmış bir komut sonucunu incelemenizi sağlar; aktarım hataları ve belirsiz uzak tamamlanma yine kendi işlemelerini gerektirir. Durum değiştiren bir komutu yalnızca çağıran yanıtını kaybettiği için tekrarlamayın.

## Proje arayüzünü büyütün {#creating-custom-commands}

Operatörler yapılandırılmış seçeneklere, bağlamsal yardıma veya onaya ihtiyaç duyduğunda [dinamik komutları](../commands/custom/creating-commands.md) seçin. Uygulamayı yeniden kullanılabilir işlevlerde tutun ve adımlar açık bir bağımlılık grafiği gerektirdiğinde [Ops ardışık düzenlerini](../ops/pipeline.md) kullanın. İkisi de alternatif bir kabuk çalıştırıcısı gerektirmez.

`--dry-run` seçilen komuta özgüdür. 0.13.10 sürümünde betik ve görev önizlemeleri programı yürütmez. Yürütülebilir değerler gerektiren yapılandırma önizleme sırasında reddedilir. Bir önizleme bağlantıyı, hizmet sağlığını veya nihai sonucu kanıtlayamaz; bkz. [`run` sözleşmesi](../commands/built-in/run.md).

## Ayrıca bkz. {#see-also}

- [İlk otomasyonunuz](../guides/automation/first-automation.md) katılımsız bir katalog testi çalıştırır.
- [Bir proje iş akışı tasarlama](../guides/automation/workflow-design.md) türlendirilmiş bir seçenekle bir Ops denetimi ekler.
- [Temel kavramlar](./core-concepts.md): yürütme, hedefler ve sahiplik.
- [Yapılandırma](../configuration/overview.md): dosyalar, profiller ve değişkenler.
- [Görevler](../configuration/tasks/overview.md): desteklenen görev davranışı ve sınırları.
- [`run` referansı](../commands/built-in/run.md): argümanlar ve yürütme modları.
