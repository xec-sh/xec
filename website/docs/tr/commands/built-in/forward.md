---
title: "forward"
description: "Uzak hedeflerden yerel makineye port yönlendirmesi yapın"
slug: "/tr/docs/commands/built-in/forward"
locale: "tr"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Yerel sistem ile uzak hedefler (SSH sunucuları, Docker konteynerleri, Kubernetes pod'ları) arasında port yönlendirmesi yapın.

## Özet {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Açıklama {#description}

`forward` komutu, yerel makineniz ile uzak hedefler arasında port yönlendirme tünelleri kurar. SSH port yönlendirmeyi, Docker konteyner port eşlemeyi ve Kubernetes pod port yönlendirmeyi destekler.

## Argümanlar {#arguments}

- `<target>` - Yönlendirilecek hedef (SSH sunucusu, Docker konteyneri veya Kubernetes pod'u)
- `<port-mapping>` - Port eşleme belirtimi (aşağıdaki Port Eşleme Biçimi bölümüne bakın)

### Port Eşleme Biçimi {#port-mapping-format}

Port eşlemeleri şu şekillerde belirtilebilir:
- `PORT` - Aynı port numarasını yönlendir (`local:PORT` → `remote:PORT`)
- `LOCAL:REMOTE` - Yerel portu farklı bir uzak porta yönlendir
- `0:REMOTE` - Kullanılabilir yerel portu otomatik seç
- `PORT1,PORT2` - Birden fazla portu yönlendir (virgülle ayrılmış)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Birden fazla özel eşleme

## Seçenekler {#options}

### Ortak Seçenekler {#common-options}

- `-o, --output <format>` - Çıktı biçimi: `text` (varsayılan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Yapılandırma dosyasının yolu

### Genel Seçenekler {#general-options}

- `-p, --profile <profile>` - Kullanılacak yapılandırma profili
- `-i, --interactive` - Port yönlendirme kurulumu için etkileşimli mod
- `-b, --bind <address>` - Yerel bağlama adresi (varsayılan: `127.0.0.1`)
- `-r, --reverse` - Ters port yönlendirme (uzaktan yerele) - yalnızca SSH hedefleri için
- `--background` - Port yönlendirmeyi arka planda çalıştır
- `-v, --verbose` - Ayrıntılı çıktıyı etkinleştir
- `-q, --quiet` - Çıktıyı bastır
- `--dry-run` - Kurulum yapmadan port yönlendirmeyi önizle

## Örnekler {#examples}

### Temel Port Yönlendirme {#basic-port-forwarding}

Yaygın servis portlarını yönlendirin:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Özel Port Eşleme {#custom-port-mapping}

Farklı yerel portlara eşleyin:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Otomatik Port Seçimi {#auto-port-selection}

Kullanılabilir yerel portları Xec'in seçmesine izin verin:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Farklı Bağlama Adresleri {#different-bind-addresses}

Yerel bağlama adresini denetleyin:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Arka Plan Modu {#background-mode}

Port yönlendirmeyi arka planda çalıştırın:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Etkileşimli Mod {#interactive-mode}

Yapılandırma için etkileşimli istemleri kullanın:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Hedef Türleri {#target-types}

### SSH Sunucuları {#ssh-hosts}

SSH tünelleri üzerinden port yönlendirin:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Docker Konteynerleri {#docker-containers}

Docker konteynerlerinden port yönlendirin:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Kubernetes Pod'ları {#kubernetes-pods}

Kubernetes pod'larından port yönlendirin:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## İleri Düzey Kullanım {#advanced-usage}

### Çoklu Port Yönlendirme {#multiple-port-forwarding}

Aynı anda birden fazla portu yönlendirin:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Tünel Zincirleri {#tunnel-chains}

Karmaşık yönlendirme senaryoları oluşturun:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Servis Keşfi {#service-discovery}

Servis keşfi kalıplarıyla birlikte kullanın:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Yapılandırma {#configuration}

`.xec/config.yaml` içinde varsayılan yönlendirme seçeneklerini ayarlayın:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Ağ Güvenliği {#network-security}

### Bağlama Adresi Güvenliği {#bind-address-security}

- `127.0.0.1` (varsayılan) - Yalnızca yerel erişim
- `0.0.0.0` - Ağ üzerinden erişilebilir (dikkatli kullanın)
- Belirli IP - Belirli bir ağ arayüzüne bağlayın

### Güvenlik Duvarı Hususları {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

**Port zaten kullanımda:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**İzin reddedildi (1024'ten küçük portlar):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Bağlantı reddedildi:**
- Hedef servisin çalıştığını doğrulayın
- Güvenlik duvarı kurallarını kontrol edin
- Hedef yapılandırmasını onaylayın

### Hata Ayıklama {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Temizlik {#cleanup}

Port yönlendirmeleri şu durumlarda otomatik olarak temizlenir:
- İşlem sonlandırıldığında (`Ctrl+C`)
- Terminal oturumu sona erdiğinde
- Sistem kapatıldığında

Arka plan yönlendirmeleri için:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Performans Hususları {#performance-considerations}

- SSH yönlendirmesi şifreleme yükü ekler
- Docker yönlendirmesi verimlilik için `socat` kullanır
- Kubernetes yönlendirmesi yerel `kubectl` kullanır
- Mümkün olduğunda birden fazla port aynı tüneli paylaşır

## Sınırlamalar {#limitations}

- Ters yönlendirme (`-r`) yalnızca SSH hedefleri için kullanılabilir
- UDP yönlendirme desteklenmez
- Dinamik port yönlendirme (SOCKS) kullanılamaz
- Hedef başına en fazla 65535 port desteklenir

## İlgili Komutlar {#related-commands}

- [on](on.md) - SSH sunucularında komut çalıştırın
- [in](in.md) - Konteynerlerde/pod'larda komut çalıştırın
- [copy](copy.md) - Hedeflere/hedeflerden dosya aktarın

## Çıkış Kodları {#exit-codes}

- `0` - Başarılı, yönlendirme kuruldu
- `1` - Genel hata
- `2` - Geçersiz argümanlar
- `3` - Hedef bulunamadı
- `4` - Port bağlama başarısız oldu
- `5` - Ağ hatası
