---
title: "config"
description: "Proje yapılandırmasını, hedefleri, değişkenleri ve görevleri inceleyin ve düzenleyin"
slug: "/tr/docs/commands/built-in/config"
locale: "tr"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config`, proje yapılandırmasını yürütme sırasında kullanılan aynı yükleyici, şema ve hedef tanımları üzerinden düzenler. Yapılan değişiklikler proje dosyasındaki yorumları ve ilgisiz ayarları korur.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Yapılandırmayı okuma {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list`, çözümlenmiş yapılandırmayı okur. `--path` iç içe geçmiş bir alt ağacı seçer. `--json` seçeneği `list` tarafından da kabul edilir. `get` nokta gösterimiyle tek bir değer seçer. `view --defaults`, insan tarafından okunabilir görünümde devralınan varsayılanları ayırt eder.

## Değerleri düzenleme {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

`--json` bir JSON değerini ayrıştırmadığı sürece değerler dize olarak kalır. `set` ve `unset`, dosyayı koruyarak önerilen değişikliği göstermek için `--dry-run` seçeneğini kabul eder. Düzenleme işlemi proje belgesini değiştirir ve devralınan yapılandırmayı özgün kaynağında bırakır.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Etkileşimli düzenleme {#interactive-editing}

Hedeflere, değişkenlere, görevlere, varsayılanlara ve özel ayarlara göz atmak için bir terminalde `xec config` komutunu çalıştırın. Etkileşimli düzenleyici Kit istemlerini kullanır. İptal işlemi, geçerli düzenlemeyi kaydedilmeden önce sonlandırır.

Etkileşimli komutlar hem terminal girdisi hem de çıktısı gerektirir. CI, yönlendirilmiş girdi, `--quiet` ve makine çıktısı modları, bunları destekleyen işlemler için açık argümanlar gerektirir.

## Hedefler {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add`, bir SSH ana bilgisayarı, Docker konteyneri veya Kubernetes pod'u ile bağlantı ayarlarını ister. `edit`, adlandırılmış tanımı açar. `hosts.staging` veya `containers.worker` gibi nitelikli bir tanımlayıcı tam olarak ilgili girdiyi seçer. Tek bir tanımı belirttiğinde yalın bir ad da kabul edilir.

`delete` onay ister. `--force`, otomasyon için adlandırılmış tanımın silinmesini açıkça onaylar. `add`, `edit` ve `delete` seçenekleri `--dry-run` desteğine sahiptir.

## Değişkenler {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

`vars set` komutuna bir değer vermek, boş dize dahil olmak üzere bu değeri doğrudan yazar. Değerin verilmemesi bir istem açar. Değişken adları büyük harfler, rakamlar ve alt çizgiler kullanır ve bir harf veya alt çizgi ile başlar.

`import`, belirtilen `.env` dosyasından atamaları okur. `export`, geçerli değişkenleri belirtilen dosyaya yazar. Kayıtlı `$secret:` başvuruları, okuyucuyu `xec secrets get` komutuna yönlendiren yorumlar olarak çıktıya yazılır.

`vars delete`, `--force` bulunmadığı sürece terminalde onay ister. `set`, `delete` ve `import` seçenekleri `--dry-run` kabul eder.

## Görevler {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view`, adlandırılmış görevi gösterir. `create`, etkileşimli bir tanım düzenleyici açar. `validate`, yürütücü tarafından desteklenen görev biçimlerini denetler. `delete`, tam olarak adlandırılmış görevi onaylar; otomasyon için `--force` kullanılır. `create` ve `delete` seçenekleri `--dry-run` kabul eder.

## Varsayılanlar {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Dört düzenleyici, tüm istem akışı başarıyla tamamlandıktan sonra hedef veya komut varsayılanlarını yazar. Her biri `--dry-run` kabul eder. Sıradan dosyalar varsayılanları örtük bırakabilir. Katılımsız ve açık bir değişiklik için `config set` kullanın.

Geçerli kaynak kod, komut varsayılanı düzenleyicisini kayıtlı yerel komut seçeneklerinden ve alt komutlardan türetir. Artık var olmayan `exec`, `sync` veya yalnızca takma ad olan `cp` şemalarını duyurmaz. Bilinmeyen anahtarlar ve yalnızca çağrıya özgü denetimler reddedilir. Bu değişiklik yayımlanan 0.12.0 sürümünden daha yenidir.

## Doğrulama ve doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate`, yapılandırmayı yükler ve şema, hedef ve görev tanımı sorunlarını bildirir. Doğrulama hataları başarısız bir çıkış durumu üretir. `validate --output json`, `valid`, `errors` ve `warnings` alanlarını içeren tek bir belge döndürür. `doctor --output json`, kendi değişikliklerini ve doğrulama sonucunu tek bir belgede birleştirir.

`doctor`, yapılandırma sürümünü normalleştirir ve eksik proje meta verilerini önerir. Geçerli kaynak kodda, herhangi bir düzeltme yazmadan önce önerilen adayın tamamını doğrular; geçersiz yerel komut seçenekleri de yazma işlemini engeller. `--dry-run`, bu adayı kaydetmeden doğrular ve önizlemesini gösterir. `--defaults`, her CLI veya bağdaştırıcı varsayılanının ikinci bir envanterini değil, paylaşılan temel yapıyı (`version: '1.0'` ve yerel hedefi) ekler.

Bu doğrulama ve varsayılan düzeltmeleri npm 0.12.0 sürümünden daha yenidir. O sürümde önerilen düzenlemeleri gözden geçirin ve düzenleme sonrasında açıkça doğrulama çalıştırın. Meta veriler isteğe bağlıdır ve bir Kubernetes hedefi, açık bir pod adı olmadan etiketle pod seçimi yapabilir.

## Yapılandırma güveni {#configuration-trust}

Komut ikamesi içeren bir yapılandırma, yükleme sırasında kod çalıştırabilir. Onay, gözden geçirilen dosya içeriğiyle ilişkilendirilir.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust`, en yakın `.xec/config.yaml` veya `.xec/config.yml` dosyasını komutlarını yüklemeden bulur ve ardından onay ister. `--list` mevcut onayları gösterir. `--revoke`, seçili proje yapılandırması için onayı kaldırır.

## İlgili kılavuzlar {#related-guides}

- [Yapılandırma dosyaları](../../configuration/config-file.md)
- [Yapılandırma doğrulama](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
