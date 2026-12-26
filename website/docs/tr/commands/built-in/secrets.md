---
title: "secrets"
description: "Gizli verileri CLI üzerinden güvenli bir şekilde yönetin"
slug: "/tr/docs/commands/built-in/secrets"
locale: "tr"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Gizli verileri (secrets) ve hassas yapılandırma bilgilerini güvenli bir şekilde yönetin.

## Özet {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Açıklama {#description}

`secrets` komutu; parolalar, API anahtarları, belirteçler (tokens) ve sertifikalar gibi hassas verilerin güvenli bir şekilde saklanmasını ve yönetilmesini sağlar. Gizli veriler disk üzerinde şifreli olarak tutulur ve yapılandırma dosyaları ile betiklerde referans gösterilebilir.

## Alt Komutlar {#subcommands}

### set {#set}

Bir gizli veri değerini ayarlar. Terminalde değer maskelenmiş bir istemle (prompt) sorulur; standart girdi (stdin) borulandığında (piped) ise borulanan girdi değer olarak atanır (sondaki tek bir yeni satır karakteri çıkarılır).

```bash
xec secrets set <key> [options]
```

**Seçenekler:**
- `--value <value>` - Gizli veri değeri. Komut çalışırken işlem (process) listesinde görünür; bu nedenle etkileşimli istemi veya stdin'i tercih edin.

**Örnekler:**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

Bir gizli veri değerini alır.

```bash
xec secrets get <key>
```

**Örnekler:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Tüm gizli veri anahtarlarını listeler (değerler hiçbir zaman gösterilmez).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` seçeneği `{ "secrets": [...], "total": n }` çıktısını verir ve ister alt komutta ister grupta yazılsın aynı şekilde çalışır; `secrets list -o json` ile `secrets -o json list` aynı istektir. (0.10.2 sürümüne kadar tüm standart bayraklar burada eksikti: bu komut kendi ayrıştırıcısını kullanıyordu ve `-o` için "unknown option" yanıtı veriyordu.)

**Örnekler:**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

Bir gizli veriyi siler.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Seçenekler:**
- `-f, --force` - Onay istemini atla

**Örnekler:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Rastgele bir gizli veri oluşturur.

```bash
xec secrets generate <key> [options]
```

**Seçenekler:**
- `-l, --length <length>` - Gizli veri uzunluğu (varsayılan: 32)
- `-f, --force` - Onay almadan mevcut gizli verinin üzerine yaz

**Örnekler:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Gizli verileri dışa aktarır (UYARI: düz metin çıktısı üretir).

```bash
xec secrets export [options]
```

**Seçenekler:**
- `-f, --format <format>` - Çıktı biçimi: json, env (varsayılan: json)
- `--force` - Onay uyarısını atla

**Örnekler:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Gizli verileri dosyadan veya stdin'den içe aktarır.

```bash
xec secrets import [options]
```

**Seçenekler:**
- `-f, --file <file>` - Girdi dosyası (belirtilmezse stdin kullanılır)
- `--format <format>` - Girdi biçimi: json, env (varsayılan: json)

**Örnekler:**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## Etkileşimli Mod {#interactive-mode}

Argümansız çağrıldığında `secrets` komutu etkileşimli moda girer:

```bash
xec secrets
```

Etkileşimli mod, gelişmiş güvenlik istemleri ve doğrulama ile tüm gizli veri işlemleri için menü tabanlı bir arayüz sunar. Çalışması için bir terminal gerektirir; bir boru hattında (pipe) veya CI ortamında bunun yerine kullanılacak alt komutları belirten bir hatayla sonlanır.

## Etkileşimsiz Kullanım {#non-interactive-use}

Standart çıktı (stdout) bir terminal olmadığında (boru hattı, CI, `NO_COLOR`), komut ikamesinin (command substitution) temiz değerler yakalayabilmesi için çıktı yalnızca düz satırlardan oluşur; döndürücüler (spinners), çerçeveler veya renkler kullanılmaz:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Durum iletileri stderr'e yazılır. Kullanıcıdan onay isteyecek her işlem — `delete` ve `export` onayları, mevcut bir anahtarın üzerine `generate` çalıştırma — asılı kalmak yerine `--force` olmadan reddedilir.

## Gizli Veri Depolama {#secret-storage}

### Şifreleme {#encryption}

Gizli veriler endüstri standardı şifreleme kullanılarak şifrelenir:

- **Algoritma**: AES-256-GCM
- **Anahtar türetme**: Bellek yoğun (memory-hard) olan ve bu sayede PBKDF2'nin dayanamadığı GPU saldırılarına direnç gösteren scrypt
- **Tuz (Salt)**: Her gizli veri için benzersiz
- **IV**: Her gizli veri için benzersiz

### Depolama Konumu {#storage-location}

Gizli veriler, kullanıldıkları projeye aittir. Depo, yapılandırmanın yanında yer alır:

:::filetree{title="<proje>/.xec/secrets/"}
- `.gitignore` — İlk kullanımda yazılır; tüm dizini hariç tutar
- `.index.json` — Değerleri değil, hangi anahtarların var olduğunu tutar
- `<sha256>.secret` — Her anahtar için 0600 izinli bir şifreli kayıt
:::
`.gitignore` dosyası özellikle deponun içinde yer alır. Gizli veriler çalışma ağacında bulunur ve tek bir `git add -A` komutuyla yayımlanma riski taşır; depo geçmişine giren bir kimlik bilgisi dosyayı sonradan silmekle ortadan kalkmaz. Bu nedenle depo, ilk commit'ten önce birinin bunu akıl etmiş olmasına güvenmek yerine kendini otomatik olarak hariç tutar. Bu dosyayı düzenlerseniz yaptığınız değişiklikler korunur.

Daha önceki bir sürümden kalma `~/.xec/secrets/` altındaki bir depo okunmaz veya taşınmaz. `xec secrets` bunu bir kez bildirir ve istediklerinizi kopyalamanız için gerekli komutu gösterir:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Sağlayıcı Desteği {#provider-support}

Üç sağlayıcı uygulanmıştır:

- **local** (varsayılan): yukarıda anlatıldığı gibi şifreli dosyalar
- **env**: işlem ortamından (process environment) okur; platformun gizli verileri zaten tuttuğu CI ortamlarında kullanışlıdır
- **git**: ekiplerin bu yolla paylaşabilmesi için kodla birlikte commit'lenen şifreli kayıtlar

`vault`, `1password`, `aws-secrets` ve `dotenv` tanınan adlardır ancak henüz uygulanmamıştır. Bunlardan birini yapılandırmak, sessizce `local` sağlayıcısına geri dönmek (fallback) yerine hata üretir; sessiz bir geri dönüş, değerlerinizin aslında bulunmadıkları bir yerde saklandığına inanmanıza yol açar.

## Gizli Verileri Kullanma {#using-secrets}

### Komut satırında {#on-the-command-line}

`--env` içindeki `secret://name` ifadesi değeri buradan okur ve uzak işlemin ortamına iletir:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Değeri doğrudan — `-e PGPASSWORD=hunter2` gibi — yazdığınızda bu değer kabuk geçmişinizde, çağrıyı yankılayan her günlükte ve karşı taraftaki `ps` çıktısında yer alır. Bir referans ise komut satırının hiçbir zaman parçası olmaz: SSH, docker ve kubectl ortam değişkenlerini bant dışı (out of band) olarak iletir.

Değer aynı zamanda iletilmeden önce maskeleyiciye (masker) kaydedilir; böylece komut bu değeri yazdırsa bile komut yankılarında, akış çıktılarında, olaylarda ve hata iletilerinde gizlenir:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Hiçbir yerde tutulmayan bir anahtara yapılan referans, herhangi bir şey çalıştırılmadan önce anahtarın adını belirterek başarısız olur.

## Yapılandırmada Gizli Verileri Kullanma {#using-secrets-in-configuration}

### Değişken Enterpolasyonu {#variable-interpolation}

Yapılandırma dosyalarında gizli verilere referans verin:

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### Görev Parametreleri {#task-parameters}

Görev tanımlarında gizli verileri kullanın:

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### Betik Erişimi {#script-access}

Betiklerde gizli verilere erişin:

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## Gizli Veri Doğrulama {#secret-validation}

### Anahtar Biçimi {#key-format}

Gizli veri anahtarları belirli kurallara uymalıdır:

- Bir harf ile başlamalıdır (A-Z, a-z)
- Yalnızca harf, rakam, tire, nokta ve alt çizgi içerebilir
- Örnekler: `API_KEY`, `database.password`, `jwt-secret`

### Değer Kısıtlamaları {#value-constraints}

- Minimum uzunluk: 1 karakter
- Maksimum uzunluk: 64KB
- İkili (binary) veri desteği (base64 kodlu)
- UTF-8 metin kodlaması

## Dışa Aktarma Biçimleri {#export-formats}

### JSON Biçimi {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Ortam Değişkeni Biçimi {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Not: Ortam değişkeni biçimi anahtarların başına `SECRET_` ön ekini ekler ve alt çizgilerle büyük harfe dönüştürür.

## İçe Aktarma Biçimleri {#import-formats}

### JSON İçe Aktarma {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Ortam Değişkeni İçe Aktarma {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Güvenlik En İyi Uygulamaları {#security-best-practices}

### Gizli Veri Oluşturma {#secret-creation}

1. Gizli veri girişi için **etkileşimli modu kullanın** (kabuk geçmişine girmesini önler)
2. Mümkün olduğunda **rastgele gizli veriler oluşturun**
3. Amacı açıkça belirten **anlamlı adlar kullanın**
4. **Gizli verileri düzenli olarak döndürün (rotate)**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Gizli Veri Kullanımı {#secret-usage}

1. **Gizli veri değerlerini asla günlüğe (log) yazdırmayın**
2. İşlemlerde **ortam değişkenlerini kullanın**
3. **Gizli veri kapsamını** yalnızca gerekli bileşenlerle sınırlandırın
4. **Gizli veri erişimini denetleyin**

### Depolama Güvenliği {#storage-security}

1. Şifreli gizli veri deposunun **düzenli yedeklerini alın**
2. **Güvenli yedek depolama** kullanın
3. Uzun ömürlü gizli veriler için **anahtar döndürme** uygulayın
4. **Erişim izleme** gerçekleştirin

## Yedekleme ve Kurtarma {#backup-and-recovery}

### Manuel Yedekleme {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Kurtarma {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Sistemler Arası Geçiş {#migration-between-systems}

### Kaynaktan Dışa Aktarma {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Hedefe İçe Aktarma {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

**"Permission denied" hataları:**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**"Secret not found" hataları:**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**"Decryption failed" hataları:**
- Bozulmuş gizli veri deposuna veya yanlış şifreleme anahtarına işaret eder
- Varsa yedekten geri yükleyin
- Gerekirse gizli verileri yeniden oluşturun

### Hata Ayıklama Modu {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Performans Dikkat Noktaları {#performance-considerations}

- **Önbellekleme**: Güvenlik nedeniyle gizli veriler varsayılan olarak önbelleğe alınmaz
- **Toplu işlemler**: Birden fazla gizli veri için içe/dışa aktarmayı kullanın
- **Ağ depolama**: Gizli veri depolama için ağ dosya sistemlerinden kaçının
- **Anahtar türetme**: İlk erişim, PBKDF2 nedeniyle daha yavaş olabilir

## İlgili Komutlar {#related-commands}

- [config](config.md) - Gizli veri referanslarıyla yapılandırmayı yönetin
- [run](run.md) - Gizli veri erişimiyle betikleri çalıştırın
- [inspect](inspect.md) - Yapılandırmayı inceleyin (gizli veriler maskelenir)

## Yapılandırma {#configuration}

Gizli veri davranışı `.xec/config.yaml` içinde yapılandırılabilir:

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## Çıkış Kodları {#exit-codes}

- `0` - Başarılı
- `1` - Genel hata
- `2` - Geçersiz argümanlar
- `3` - Gizli veri bulunamadı
- `4` - Şifreleme/şifre çözme hatası
- `5` - İzin hatası
