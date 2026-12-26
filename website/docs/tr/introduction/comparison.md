---
title: "Diğer Araçlarla Karşılaştırma"
description: "Xec'in benzer araçlarla nasıl karşılaştırıldığı ve her birinin ne zaman kullanılacağı"
slug: "/tr/docs/introduction/comparison"
locale: "tr"
canonicalId: "introduction/comparison"
canonicalSha256: "fc29a1a78b4c55e0"
---

# Diğer Araçlarla Karşılaştırma {#comparison-with-other-tools}

Xec'in diğer araçlarla nasıl karşılaştırıldığını anlamak, ihtiyaçlarınız için doğru çözümü seçmenize yardımcı olur.

## Hızlı Karşılaştırma Matrisi {#quick-comparison-matrix}

Onay işaretlerini saymak yerine sorumluluğa göre seçim yapın. Xec tipli yürütme ve orkestrasyon sağlar; mevcut bir aracın durum modelinin sahipliğini üstlenmeden o aracı çağırabilir.

| Sorumluluk | Xec'in rolü | Tamamlayıcı araç |
| --- | --- | --- |
| Betikler ve proje komutları | TypeScript yürütme, hedefler, dinamik CLI ve Kit istemleri | Küçük yerel komutlar için yerel kabuk (shell) |
| Paket derleme grafiği ve çıktı yeniden kullanımı | Kontrolleri koordine etme ve deponun derleme komutunu çağırma | [Turbo](https://turborepo.com/docs/crafting-your-repository/caching), girdilerin parmak izini alır ve önbelleğe alınmış görev çıktılarını geri yükler |
| Sunucu yapılandırması | Tipli operasyonel iş akışları ve açık doğrulama çalıştırma | [Ansible](https://docs.ansible.com/ansible/latest/getting_started/index.html), envanterler ve modüller aracılığıyla istenen durumu yönetir |
| Altyapı sağlama (provisioning) | Planlama/uygulama adımlarını ve uygulamaya özel kontrolleri çağırma | [Terraform](https://developer.hashicorp.com/terraform/intro), kaynak durumuna ve sağlama planlarına sahiptir |
| Konteynerler ve pod'lar | Tutarlı yürütme/sonuçlar, aktarım ve yönlendirme API'leri sağlama | Konteyner/küme durumuna hâlâ Docker ve Kubernetes sahiptir |
| Uygulama yaşam döngüsü | Dağıtım kancalarını (hooks) çalıştırma ve sonuçlarını inceleme | Uzun ömürlü servislere bir süreç yöneticisi veya platform sahiptir |

Xec'in `Pipeline` matrisi parametreleri geçerli yürütücü üzerinde genişletir. İşletim sistemlerini sağlamaz veya Node sürümlerini kurmaz. `cache` alanı ayrılmıştır; derleme aracının çıktı önbelleğini kullanın. Komut sonucu önbellekleme Core içinde ayrıca mevcuttur ve uygun bir geçersiz kılma politikası gerektirir.

## Ayrıntılı Karşılaştırmalar {#detailed-comparisons}

## Xec vs SSH/Kabuk Betikleri {#xec-vs-sshshell-scripts}

### Geleneksel Kabuk Betikleri {#traditional-shell-scripts}
```bash
# Shell script
ssh user@server1 "cd /app && git pull && npm install"
ssh user@server2 "cd /app && git pull && npm install"
docker exec container1 "python manage.py migrate"
```

### Xec Yaklaşımı {#xec-approach}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const servers = ['server1', 'server2'];
await parallel(servers.map(s => $.ssh(s)`
  cd /app
  git pull
  npm install
`));
await $.docker({ container: 'container1' })`python manage.py migrate`;
```

**Kabuk Betikleri ne zaman kullanılmalı:**
- Basit, tek seferlik görevler
- Node.js bulunmayan sistemler
- En az bağımlılık gerektiren durumlar

**Xec ne zaman kullanılmalı:**
- Karmaşık çoklu ortam iş akışları
- Hata yönetimi ve yeniden deneme ihtiyacı
- Tip güvenliği ve IDE desteği istendiğinde
- Bağlantı havuzlama gerektiğinde

## Xec vs Ansible {#xec-vs-ansible}

### Ansible Playbook {#ansible-playbook}
```yaml
# ansible-playbook.yml
- hosts: webservers
  tasks:
    - name: Update code
      git:
        repo: https://github.com/example/app
        dest: /app
    - name: Install dependencies
      npm:
        path: /app
```

### Xec Eşdeğeri {#xec-equivalent}
```typescript
// Xec script
import { $, parallel } from '@xec-sh/core';

const webservers = ['deploy@web-1', 'deploy@web-2'];
await parallel(webservers.map(host => $.ssh(host)`
  cd /app
  git pull
  npm install
`));
```

Ansible normalde yönetilen sunucuları kontrol düğümünden kontrol eder; kalıcı olarak kurulmuş bir Ansible aracısı gerektirmez.

**Ansible ne zaman kullanılmalı:**
- Büyük ölçekli yapılandırma yönetimi
- Eşpotansiyel (idempotent) işlemler gerektiğinde
- Karmaşık envanter yönetimi
- Ekip YAML/bildirimsel yaklaşımı tercih ettiğinde

**Xec ne zaman kullanılmalı:**
- Geliştirici odaklı otomasyon
- TypeScript/JavaScript ekipleri
- Daha basit dağıtım iş akışları
- Aracı ek yükü olmadan daha hızlı yürütme

## Xec vs Terraform {#xec-vs-terraform}

### Terraform Yapılandırması {#terraform-configuration}
```hcl
# main.tf
resource "null_resource" "deploy" {
  provisioner "remote-exec" {
    inline = [
      "cd /app",
      "git pull",
      "docker-compose up -d"
    ]
  }
}
```

### Xec Yaklaşımı {#xec-approach-1}
```typescript
// Xec script
await $.ssh('server')`
  cd /app
  git pull
  docker-compose up -d
`;
```

**Terraform ne zaman kullanılmalı:**
- Altyapı sağlama (provisioning)
- Bulut kaynaklarını yönetme
- Bildirimsel altyapı durumu
- Çoklu bulut dağıtımları

**Xec ne zaman kullanılmalı:**
- Uygulama dağıtımı ve otomasyonu
- Komut yürütme iş akışları
- Sağlama sonrası yapılandırma
- Buyurgan (imperative) görev otomasyonu

## Xec vs Docker/Kubernetes CLI {#xec-vs-dockerkubernetes-cli}

### Geleneksel CLI Komutları {#traditional-cli-commands}
```bash
# Docker commands
docker exec app-container npm run migrate
docker logs -f app-container

# Kubernetes commands
kubectl exec -it app-pod -- npm run migrate
kubectl logs -f app-pod
```

### Xec Birleşik Yaklaşımı {#xec-unified-approach}
```typescript
// Xec - same API for both
await $.docker({ container: 'app-container' })`npm run migrate`;
await $.k8s('app-pod')`npm run migrate`;

// Fetch logs from both
const dockerLogs = await $.docker().container('app-container').logs();
const k8sLogs = await $.k8s().pod('app-pod').logs();
```

**Yerel CLI'lar ne zaman kullanılmalı:**
- Basit, tek seferlik komutlar
- Etkileşimli hata ayıklama oturumları
- Doğrudan küme yönetimi

**Xec ne zaman kullanılmalı:**
- Çoklu konteyner/pod işlemleri
- Otomatikleştirilmiş iş akışları
- Ortamlar arası tutarlılık
- Programatik günlük işleme

## Xec vs zx/shelljs {#xec-vs-zxshelljs}

### zx Betiği {#zx-script}

<!-- doc-check: skip — comparison uses zx, which is not an Xec workspace dependency -->
```javascript
// zx script
import 'zx/globals';

await $`npm install`;
await $`npm run build`;
// No built-in remote execution
```

### Xec Betiği {#xec-script}
```typescript
// Xec script
import { $ } from '@xec-sh/core';

await $`npm install`;
await $`npm run build`;
// Plus remote execution
await $.ssh('server')`npm run deploy`;
await $.docker({ container: 'container' })`npm run migrate`;
```

**zx/shelljs ne zaman kullanılmalı:**
- Yalnızca yerel otomasyon
- JS içinde basit kabuk betikleme
- En az kurulum gerektiğinde

**Xec ne zaman kullanılmalı:**
- Çoklu ortam yürütme gerektiğinde
- SSH/Docker/K8s entegrasyonu gerektiğinde
- Bağlantı havuzlama ve gelişmiş özellikler
- Kurumsal dağıtım iş akışları

## Xec vs Fabric (Python) {#xec-vs-fabric-python}

### Fabric Betiği {#fabric-script}
```python
# fabfile.py
from fabric import Connection

def deploy(c):
    c.run('cd /app && git pull')
    c.run('npm install')
    c.run('pm2 restart app')

# Run with: fab -H server1,server2 deploy
```

### Xec Betiği {#xec-script-1}
```typescript
// deploy.ts
import { $, parallel } from '@xec-sh/core';

async function deploy(servers: string[]) {
  await parallel(servers.map(host => $.ssh(host)`
    cd /app
    git pull
    npm install
    pm2 restart app
  `));
}

// Run with: xec deploy.ts
```

**Fabric ne zaman kullanılmalı:**
- Python tabanlı ekipler
- Mevcut Fabric altyapısı
- Python'a özgü otomasyon

**Xec ne zaman kullanılmalı:**
- JavaScript/TypeScript ekipleri
- Modern async/await desenleri
- Tip güvenliği gereksinimleri
- Ortamlar arası yürütme

## Xec vs GitHub Actions / CI/CD {#xec-vs-github-actions--cicd}

### GitHub Actions {#github-actions}

Olayı, çalıştırıcıyı, izinleri ve matrisi iş akışının seçmesine izin verin. Bir çıktıyı karşıya yüklemek gibi sağlayıcıya özgü bir iş tamamen iş akışında kalabilir. Birkaç iş aynı test sırasını tekrarlıyorsa, bu sırayı bir [proje görevine](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) taşıyın.

### CI/CD'de Xec {#xec-in-cicd}

[Kilitli kurulumdan](../recipes/integration/github-actions.md#complete-cicd-workflow) sonra, geliştiricilerin yerel olarak kullandığı kontrollerin aynısını çalıştırın.

```yaml
- name: Check the project
  run: pnpm exec xec run ci
```

Operatörün bir girdi seçmesi veya yapılandırılmış bir raporu incelemesi gerektiğinde bir [proje komutu](../guides/automation/workflow-design.md) kullanın. Onay ve üretim kimlik bilgisi bağlamasını korumalı bir işte tutun.

## Xec vs Make {#xec-vs-make}

### Makefile {#makefile}
```makefile
deploy:
	ssh server1 'cd /app && git pull && npm install'
	ssh server2 'cd /app && git pull && npm install'
	docker exec container 'npm run migrate'
```

### Xec Görevi {#xec-task}
```yaml
# .xec/config.yaml
tasks:
  deploy:
    targets: [server1, server2]
    steps:
      - command: cd /app && git pull && npm install
      - target: container
        command: npm run migrate
```

**Make ne zaman kullanılmalı:**
- C/C++ projeleri
- Basit komut orkestrasyonu
- Yalnızca POSIX ortamlar

**Xec ne zaman kullanılmalı:**
- JavaScript/TypeScript projeleri
- Karmaşık çoklu ortam görevleri
- Programlama mantığı ihtiyacı
- Modern eşzamansız (async) yürütme

## Karar Matrisi {#decision-matrix}

### Şunlara ihtiyacınız olduğunda Xec'i seçin: {#choose-xec-when-you-need}

✅ **Çoklu ortam yürütme** - Yerel, SSH, Docker, Kubernetes
✅ **TypeScript/JavaScript** - Yerel dil desteği
✅ **Tip güvenliği** - Tam IntelliSense ve tip denetimi
✅ **Bağlantı havuzlama** - Verimli SSH bağlantı yeniden kullanımı
✅ **Modern eşzamansız desenler** - Promise'ler, async/await, akış
✅ **Birleşik API** - Tüm ortamlar için aynı kod
✅ **Geliştirici deneyimi** - Harika IDE desteği ve hata ayıklama

### Şu durumlarda alternatifleri değerlendirin: {#consider-alternatives-when}

❌ **Altyapı sağlama** - Terraform/Pulumi kullanın
❌ **Yapılandırma yönetimi** - Ansible/Puppet/Chef kullanın
❌ **Python ekosistemi** - Fabric/Invoke kullanın
❌ **Basit yerel betikler** - Kabuk betikleri veya zx kullanın
❌ **Yalnızca Kubernetes** - Helm/Kustomize kullanın
❌ **Yalnızca CI/CD** - Yerel CI/CD özelliklerini kullanın

## Geçiş Yolları {#migration-paths}

### Kabuk Betiklerinden Xec'e {#from-shell-scripts-to-xec}
```bash
# Before: shell script
ssh user@server "deploy.sh"

# After: Xec
await $.ssh('server')`deploy.sh`;
```

### Ansible'dan Xec'e {#from-ansible-to-xec}
```yaml
# Before: Ansible
- command: deploy.sh
  delegate_to: "{{ item }}"
  with_items: "{{ servers }}"
```
```typescript
// After: Xec
import { $, parallel } from '@xec-sh/core';

const servers = ['deploy@web-1', 'deploy@web-2'];
await parallel(servers.map(host => $.ssh(host)`deploy.sh`));
```

### zx'ten Xec'e {#from-zx-to-xec}
```javascript
// Before: zx (local only)
await $`deploy.sh`;

// After: Xec (anywhere) — target local, SSH, Docker or Kubernetes with the
// same chain, e.g. an SSH host:
await $.ssh('deploy@web-1')`deploy.sh`;
```

## Performans Karşılaştırması {#performance-comparison}

Araçları aynı komut, hedef, bağlantı yeniden kullanım politikası ve çıktı hacmine göre ölçün. Bu proje burada tekrarlanabilir bir araçlar arası bellek veya gecikme karşılaştırması yayınlamamaktadır. Bağlantı havuzlama tekrarlanan SSH kurulum maliyetini azaltabilir; ancak rastgele komutları hızlandırmaz ve dağıtım araçlarının farklı semantikleri vardır.

## Özet {#summary}

Xec, otomasyon araçları ekosisteminde benzersiz bir boşluğu doldurur:

- **Geliştiriciler için**: Doğal TypeScript/JavaScript sözdizimi
- **DevOps için**: Birleşik çoklu ortam yürütme
- **Ekipler için**: Tip güvenliği ve sürdürülebilirlik
- **Ölçek için**: Bağlantı havuzlama ve paralellik

Buyurgan programlamanın esnekliği ve bildirimsel yapılandırmanın kolaylığıyla çoklu ortam komut yürütmeye modern ve tip güvenli bir yaklaşım istediğinizde Xec'i seçin.

## İlgili Belgeler {#related-documentation}

- [Xec Ne Zaman Kullanılmalı](./when-to-use.md) - Ayrıntılı kullanım senaryoları
- [Geçiş Kılavuzları](../migration/from-shell-scripts.md) - Diğer araçlardan geçiş
- [Hızlı Başlangıç](./quick-start.md) - Xec ile çalışmaya başlayın
- [Örnekler](../recipes/index.md) - Gerçek dünya örnekleri
