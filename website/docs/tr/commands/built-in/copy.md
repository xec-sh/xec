---
title: "copy"
description: "Hedefler arasında dosya ve dizin kopyalayın"
slug: "/tr/docs/commands/built-in/copy"
locale: "tr"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Hedefler (yerel, SSH sunucuları, Docker konteynerleri, Kubernetes pod'ları) arasında dosya ve dizin kopyalayın.

## Özet {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Açıklama {#description}

`copy` komutu, Xec ortamınızdaki farklı hedefler arasında dosya ve dizin aktarımı yapar. Yerel dosya sistemi, SSH sunucuları, Docker konteynerleri ve Kubernetes pod'larının herhangi bir kombinasyonu arasında kopyalamayı destekler.

## Argümanlar {#arguments}

- `<source>` - `[target:]path` biçiminde kaynak yol
- `<destination>` - `[target:]path` biçiminde hedef yol

### Yol Biçimi {#path-format}

Yollar şu biçimlerde belirtilebilir:
- `path` - Yerel yol (göreli veya mutlak)
- `local:path` - Açık yerel yol
- `hosts.name:path` - SSH sunucusu yolu
- `containers.name:path` - Docker konteyneri yolu
- `pods.name:path` - Kubernetes pod yolu

## Seçenekler {#options}

### Ortak Seçenekler {#common-options}

- `-o, --output <format>` - Çıktı biçimi: `text` (varsayılan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Yapılandırma dosyasının yolu

### Genel Seçenekler {#general-options}

- `-p, --profile <profile>` - Kullanılacak yapılandırma profili
- `-i, --interactive` - Dosyaları ve seçenekleri seçmek için etkileşimli mod
- `-r, --recursive` - Dizinleri özyinelemeli olarak kopyala
- `--preserve` - Dosya özniteliklerini koru (zaman damgaları, izinler)
- `-f, --force` - Mevcut dosyaların üzerine yazmaya zorla
- `--parallel` - Birden fazla dosyayı paralel olarak kopyala
- `--max-concurrent <n>` - En fazla eşzamanlı kopyalama işlemi (varsayılan: 4)
- `-v, --verbose` - Ayrıntılı çıktıyı etkinleştir
- `-q, --quiet` - Çıktıyı bastır
- `--dry-run` - Kopyalama işlemlerini yürütmeden önizle

## Örnekler {#examples}

### Temel Dosya Kopyalama {#basic-file-copy}

Yerelden uzağa tek bir dosya kopyalayın:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Dizin Kopyalama {#directory-copy}

`-r` bayrağıyla dizinlerin tamamını kopyalayın:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Çoklu Hedefler {#multiple-targets}

Joker karakterler kullanarak birden fazla hedeften veya birden fazla hedefe kopyalayın:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Hedefler Arası Kopyalama {#cross-target-copy}

Farklı hedef türleri arasında doğrudan kopyalayın:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Gelişmiş Kullanım {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## Desenler ve Joker Karakterler {#patterns-and-wildcards}

`copy` komutu çeşitli desen eşleştirmelerini destekler:

- `*` - Herhangi bir karakter dizisiyle eşleşir
- `?` - Tek bir karakterle eşleşir
- `{a,b,c}` - Küme parantezi açılımı
- `**` - Özyinelemeli eşleşme (yollarda kullanıldığında)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Hedef Çözümleme {#target-resolution}

Hedefler `.xec/config.yaml` dosyanızdan çözümlenir:

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## Performans Notları {#performance-considerations}

- Çoklu dosya işlemleri için `--parallel` kullanın
- Ağ kapasitesine göre `--max-concurrent` değerini ayarlayın
- Büyük dosyalar belleğe yüklenmez, akış (stream) ile aktarılır
- Uzun süren işlemler için ilerleme göstergesi görüntülenir

## Hata Yönetimi {#error-handling}

Komut yaygın hataları zarif bir şekilde ele alır:

- Kaynak dosya bulunamadı
- Hedef izni reddedildi
- Ağ bağlantısı sorunları
- Hedefe erişilemiyor
- Disk alanı sorunları

Ayrıntılı hata bilgisi için `-v, --verbose` kullanın.

## Güvenlik Notları {#security-notes}

- Parolalar yerine SSH anahtar kimlik doğrulaması tercih edilir
- `--preserve` ile dosya izinleri korunur
- Hata durumunda geçici dosyalar temizlenir
- Ayrıntılı modda hassas veriler günlüğe kaydedilmez

## İlgili Komutlar {#related-commands}

- [on](on.md) - SSH sunucularında komut çalıştırın
- [in](in.md) - Konteynerlerde/pod'larda komut çalıştırın
- [watch](watch.md) - Dosyaları değişiklikler için izleyin

## Yapılandırma {#configuration}

Komut varsayılanları `.xec/config.yaml` içinde ayarlanabilir:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Çıkış Kodları {#exit-codes}

- `0` - Başarılı
- `1` - Genel hata
- `2` - Geçersiz argümanlar
- `3` - Kaynak bulunamadı
- `4` - Hedef hatası
- `5` - Ağ hatası
