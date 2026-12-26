---
title: "Doğrulanmış paket sürümleri"
description: "Sürüm politikasını bir kez tanımlayın. Mühürlü arşivler hazırlayın, kayıt defteri baytlarını doğrulayın ve GitHub'ı aynı Git etiketinden uzlaştırın."
slug: "/tr/docs/ops/release"
locale: "tr"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Doğrulanmış paket sürümleri {#verified-package-releases}

Bir çalışma alanının tek bir sürüm (release) komutu vardır. Girdileri hedeflenen sürüm, temiz bir commit ve bir politikadır. Tamamlanmış bir sürümün bağımsız olarak kontrol edilen iki çıktısı vardır: yayımlanan paket envanteri ve aynı etiket (tag) için herkese açık bir GitHub sürümü. Tek başına itilmiş (pushed) bir etiket bunların hiçbirini kanıtlamaz.

Yeni bir proje için önce [çalışma alanı komutunu kaydedin](#use-the-library-in-another-workspace). Bunu depo kökünden, projenin kilit dosyasıyla (lockfile) birlikte çalıştırın.

## Xec'i yayımlama {#release-xec}

Çalışma alanı kökünden sabitlenmiş yayımlanan sürücüyü (driver) kullanın. CLI, `.xec/commands/release.ts` dosyasını keşfeder. Paket grafiğini pnpm içinde, derlemeyi ise projenin mevcut görevinde tutun. Git, npm, pnpm, tar ve kimliği doğrulanmış bir GitHub CLI kullanılabilir olmalıdır. Xec'in kendisi ayrıca Bun ve Zig 0.15.2 ile de derlenir.

### Omnitron kayıt defterine yayımlama {#private-registry}

Bir proje hedefini tarif içinde belirler. Omnitron adaptörü onaylı yazmalar için herkese açık okumalar ve yerel bir yayıncı (publisher) kullanır. Kayıt defteri, belirteç (token) olmadan okuma için üç proje kapsamının (scope) tümünü kabul eder. Tüketiciler için [kurulum talimatlarını](../introduction/installation.md#project-installation) kullanın.

Kararlı bir yönetilen sürüm için yayımlama adımında `--managed-registry` geçirin. Yerel bir denetleyici yalnızca onaylı bir yükleme için kısa ömürlü bir kimlik bilgisi sağlar. Yayıncıyı CI'dan, depodan ve paket derlemesinden uzak tutun.

### GitHub ve kayıt defteri sürümünü tamamlama {#full-release}

Kullanılmamış bir sürüm seçin ve envanter ile planı inceleyin. Bu komutlar projenin Omnitron kayıt defterini kullandığını varsayar. VERSION yerine başında v olmadan tam sürümü yazın.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

Hazırlık (preparation) aşaması sürüm ve değişiklik günlüğü güncellemelerini commit eder. Kurulum betikleri devre dışı bırakılmış dondurulmuş (frozen) bir anlık görüntü yükler, seçilen derlemeyi çalıştırır ve etiketlemeden önce arşivleri kontrol eder. pnpm deposunda her bağımlılık mevcutsa hazırlığa `--offline` geçirin. İtmeden önce oluşan commit'i ve özetleri (digests) inceleyin. İtme (push) işlemi dalı ve tam etiketi atomik olarak gönderir. O commit üzerindeki yapılandırılmış itme iş akışının geçmesini bekleyin.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Deneme çalıştırması (dry run) yerel kanıtları raporlar. Uzak izinleri, CI durumunu veya bir kayıt defterinin durumunu öngöremez. Gönderim (shipping) bunları ayrı ayrı kontrol eder, eksik paketleri yükler, arşivleri doğrular ve GitHub üzerindeki sürümü uzlaştırır. Son makbuz (receipt) her iki kaynağı, sürümü, commit'i, paket sayısını ve URL'yi kaydeder.

Xec için, en son kararlı GitHub Sürümü aynı zamanda ayrı bir Pages dağıtımı da ister. Sitenin yayında olduğunu onaylamak için `main` üzerindeki **Deploy Website** çalıştırmasında **verify** işini kontrol edin. Yeniden deneme veya dokümantasyon güncellemesi için [web sitesi dağıtım kılavuzunu](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy) izleyin.

## Değişiklik günlüğü ve sürüm notları {#changelog-and-release-notes}

Değişiklikleri ilgili her `CHANGELOG.md` dosyasındaki ilk `## Unreleased` başlığı altına commit edin. Sürümler değiştiğinde, hazırlık aşaması bu girdileri tarihli bir bölüme taşır. Sonucu sürüm commit'inde inceleyin.

GitHub notları Git geçmişinden ve paket envanterinden gelir. Bir taban çizgisi (baseline) olmadan, commit edilmiş geçmişi kapsarlar. Bir sürüm farkı (delta) için, gönderim veya kurtarma sırasında önceki yayımlanan sürümün tam commit kimliğiyle `--notes-from` geçirin. Yeniden denemeler için aynı taban çizgisini koruyun. Mevcut bir GitHub sürümü üzerinde farklı bir gövde işlemi durdurur.

## Yayımlanan sürücü ve üretici yeniden kullanımı {#published-driver}

Sürücüyü derlenen paketlerden bağımsız olarak sabitlenmiş tutun.
Doğrulama bitene kadar `.release-artifacts/VERSION/COMMIT` dizinini ve günlüğünü (journal) saklayın. Kurtarma işlemi orijinal arşivleri tüketir. Kabul denemeleri arasında maliyetli üretici yeniden kullanımına ihtiyaç duyan projeler, daha düşük seviyeli `prepareReleaseArtifacts` seçeneği olan `retainProducer` kullanabilir. Bu seçenek, tüm harici girdilerin bir özetini ve yalnızca kaynak içeren bir anlık görüntüde ayrı bir kabul fonksiyonu gerektirir.

## Hata ve kurtarma {#failure-and-recovery}

| Kanıt | Eylem |
| --- | --- |
| Hazırlık mühürlemeden önce başarısız oldu | Nedeni düzeltin, sürüm commit'ini inceleyin ve hazırlığı tekrarlayın. |
| İtilen bir aday zorunlu CI'ından geçemedi | Nedeni düzeltin. Değişen kaynak için yeni bir sürüm kullanın ve eski etiketi değiştirilemez (immutable) tutun. |
| Bir yükleme veya GitHub yanıtı kayboldu | Aynı gönderim komutunu tekrarlayın veya `--ship` yerine `--resume` kullanın. Kayıt defteri bayraklarını ve not aralığını koruyun. |
| Tüm kayıt defteri paketleri zaten mevcut, ancak GitHub eksik | Orijinal mühürlü partiyle `--github-only --yes` kullanın. GitHub'a yazılabilmesi için her kayıt defteri yapıtı doğrulanmalıdır. |

`--github-only` seçeneğini yalnızca tüm yüklemeler zaten başarılı olduğunda kullanın. Bu işlem GitHub'ı uzlaştırmadan önce tam etiketi ve tüm kayıt defteri baytlarını kontrol eder. İtme iş akışı kontrolünü atlar ve asla bir kayıt defteri yayıncısı istemez. Omnitron kayıt defteri için bile `--managed-registry` bayrağını koymayın.

Geçmişe dönük kurtarma için, kurulu sürücüyü `--workspace` ile orijinal sürüm kanıtlarını içeren temiz etiketli çalışma kopyasına işaret ederek çalıştırın.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Başarılı bir önizleme yine de onayladığınızda mühürlü arşivlere, tam uzak etikete ve kayıt defteri geri okumasına (readback) ihtiyaç duyar.

### Bir yükleme hâlâ kayıt defterini bekliyor {#an-upload-is-still-awaiting-the-registry}

Günlüğü saklayın. Kayıt defterinin bütünlüğünü ve indirilen baytları mühürlü arşivle karşılaştırın. Bir ağ zaman aşımı belirsiz bir sonuç bırakır. Başka bir yazma girişiminde bulunmadan önce uzlaştırın. Mevcut bir sürümü asla farklı baytlarla değiştirmeyin.

Gönderilen bir paket zaman aşımından sonra hâlâ eksikse, `--resume` komutu `Upload outcome unknown` ile durabilir. Kayıt defterinin arşivi sunmasını bekleyin ve aynı komutu yeniden deneyin. Tek başına eksik bir paket başka bir yüklemeye yetki vermez. Yalnızca eşleşen bir yetkilendirme reddi (`E401`, `ENEEDAUTH`, `E403` veya `EOTP`) yeni bir denemeye izin verir. Günlük çelişkili sonuçlar içeriyorsa, inceleme için günlüğü ve orijinal arşivleri saklayın. Yeniden denemeye zorlamak için asla girdileri silmeyin.

### GitHub SSH anahtarını reddettiğinde devam etme {#resume-when-github-rejects-the-ssh-key}

`git ls-remote --tags origin` ve `gh auth status` komutlarını ayrı ayrı kontrol edin. Git aktarımı ve GitHub API erişimi birbirinden bağımsızdır. Onaylı kimliği geri yükleyin ve kesintiye uğrayan aşamayı orijinal girdilerle tekrarlayın.

## Kitaplığı başka bir çalışma alanında kullanma {#use-the-library-in-another-workspace}

Bir pnpm çalışma alanının npm'e `@example/catalog` yayımladığını varsayalım. Yalnızca çalışma alanını yönetiyorsa kökünü `private` olarak işaretleyin. Her genel pakete bir sürüm ve bir `build` betiği verin. `node_modules/`, `.release-artifacts/`, `.xec/cache/` ve `.xec/.tmp/` yollarını `.gitignore` dosyasına ekleyerek üretilen kanıtları Git dışında tutun. Kabul edilen arşivleri ve günlüğü yeniden denemeler için erişilebilir tutun.

Çalışma alanı kökünde [paket okumalarını yapılandırın](../introduction/installation.md#project-installation) ve sürücüyü sabitleyin.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Aşağıdakini `.xec/commands/release.ts` olarak kaydedin. Kapsamı, zorunlu paketi ve GitHub deposunu birlikte değiştirin. Sürüm dalına yapılan itmelerde çalışan bir iş akışı seçin. Yalnızca etiketler veya pull request'ler tarafından tetiklenen bir iş akışı bu kontrolü karşılayamaz.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

Varsayılan derleme, genel çalışma alanlarını bağımlılık sırasıyla derler. `build` alanını yalnızca bu derlemeyi değiştirmek için sağlayın. Mühürlemeden önce paketlenmiş gerçek dosyaları kontrol etmek için `verifyArtifact` olarak [tipli bir arşiv doğrulayıcı](../scripting/basics/typescript-setup.md#complete-typescript-example) kullanın.

pnpm bağımlılıkları bir yansıdan (mirror) yüklese bile sürüm hedefi varsayılan olarak npm'dir. Onaylı bir Omnitron kapsamı için `registry` değerini `https://registry.omnitron.dev/` olarak ayarlayın ve [yönetilen sürüm](#full-release) adımlarını izleyin. Yönetilen yayımlama kararlı bir sürüm gerektirir ve CI dışında çalışır.

## Tarifi Xec üzerinden çalıştırma {#run-the-recipe-through-xec}

Komutu, bildirimleri (manifests), kilit dosyasını ve yoksayma kurallarını commit edin. Temiz bir çalışma kopyasından aşağıdaki yerel kontrolleri çalıştırın. `1.2.0` yerine önerilen sürümünüzü yazın.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Envanteri, depoyu, kayıt defterini ve iş akışını kontrol edin. Liste tüm genel çalışma alanlarını gösterir. Plan ayrıca kapsamı ve zorunlu paketleri de kontrol eder. Her adımı ayrı ayrı onaylayın. Örnekteki npm hedefi için, bu komutları yapılandırılmış bir npm yayıncısı ve kimliği doğrulanmış bir GitHub CLI ile kullanın.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Bir genel API seçme {#public-release-api}

| İhtiyaç | Genel API |
| --- | --- |
| Tam pnpm iş akışını yerel yardım ve seçeneklerle kaydetme | `@xec-sh/cli/release` içinden `workspaceRelease` |
| Yerel Git ve paket kanıtlarını programatik olarak inceleme | `@xec-sh/ops/release` içinden `planRelease(root, version)`. Sonucundaki `blockers` alanını kontrol edin. |
| Projeye özgü bir arşivi kabul etme | `@xec-sh/ops/release` içinden `PrepareReleaseOptions['verifyArtifact']` |
| Mevcut bir üreticiyi kendi sürüm kilidi altında entegre etme | `@xec-sh/ops/release` içinden `shipRelease` |

Son durum için kabul edilen envanteri, tam commit'i, depoyu, notları ve CI politikasını sağlayın. Çağıranın `publish` geri çağırması eksik yüklemeleri uzlaştırır. Ayrı `verifyRegistry` geri çağırması tüm partiyi kontrol etmeli ve herhangi bir uyumsuzlukta hata fırlatmalıdır. GitHub oluşturma işlemi yalnızca bu doğrulama başarılı olduktan sonra çalışır.

### Bir arşivi inceleme veya bir toplu işi kabul etme {#accept-a-batch}

Bu API'ler Xec 0.13.10 sürümünde mevcuttur. Bunları kullanmadan önce sabitlenmiş sürücüyü ve Ops kitaplığını birlikte yükseltin.

Kontrol tek bir pakete ait olduğunda `verifyArtifact` kullanın. `manifest` ve `files` alanları, paketlenmiş giriş noktalarını kontrol eden aynı doğrulama geçişinden gelir. Örneğin, `files.has('binding.gyp')` başka bir tar süreci başlatmadan örtük bir yerel kurulum girdisini algılar. Yollar paket köküne göredir ve dizinleri hariç tutar. Bağımsız bir tüketici aynı çifti elde etmek için `inspectPackedPackage(root, file, pkg, run)` çağırabilir. Önceden mühürlenmiş bir dosyayı okurken `verifyReleaseArtifact(artifact)` ile beklenen SHA-512 değerini kontrol edin.

Tek bir derlemeden birkaç pakete ihtiyaç duyan bir entegrasyon kontrolü için `verifyArtifacts({ workspace, artifacts, run, signal })` kullanın. Tüm bireysel doğrulayıcılar başarılı olduktan sonra bir kez çalışır. Değişmez listeden paket adına göre arşivleri seçin, tüketiciyi `run` üzerinden çalıştırın ve herhangi bir hatada hata fırlatın. Xec saklamadan önce envanteri ve her arşivin bütünlüğünü yeniden kontrol eder. İptal edilen veya başarısız olan bir kontrol mühürlemeyi engeller. `retainProducer` kullanırken kabulü bunun yerine onun `verify` geri çağırmasına yerleştirin. Bu geri çağırma yeni bir kaynak anlık görüntüsü alır ve her iki çalışma alanı doğrulayıcısıyla da birleştirilemez.

### Yerel ilerlemeyi ve CI kanıtını kontrol etme {#release-evidence}

`publicationProgress(prepared, registry)` tek bir hedef için yerel günlüğü okur. `total`, `confirmed` ve `unattempted` için sayıları, `waiting` ve `uncertain` için adları ve her `rejected` girdi için paket adını ve reddetme kodunu döndürür. Asla yükleme yapmaz veya kayıt defteriyle iletişim kurmaz. Bağımsız kayıt defteri geri okuması için `verifyPublishedRelease` kullanın.

Bir iş akışı atlanan işlerle başarılı olabiliyorsa, `requiredCI.jobs` içinde tam iş görünen adlarını sağlayın. Xec en son itme üzerinde ad başına bir başarılı sonucu kontrol eder ve yayımlamadan önce çalıştırmanın ve denemenin değişmediğini doğrular. Ayrı olarak seçilen bir iş akışı denemesi için, kaynağını doğruladıktan sonra `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` çağırın. Yinelenen eşleşmeler, eksik iş listeleri ve 100'den fazla işi olan iş akışları kontrolü durdurur.

## Ayrıca bakınız {#see-also}

- [Ops modülleri](./index.md)
- [İlk otomasyon](../guides/automation/first-automation.md)
