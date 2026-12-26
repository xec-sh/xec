---
title: "secrets"
description: "Mengelola rahasia secara aman dari CLI"
slug: "/id/docs/commands/built-in/secrets"
locale: "id"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Mengelola rahasia dan data konfigurasi sensitif secara aman.

## Sinopsis {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Deskripsi {#description}

Perintah `secrets` menyediakan penyimpanan dan pengelolaan yang aman untuk data sensitif seperti kata sandi, kunci API, token, dan sertifikat. Rahasia dienkripsi saat disimpan dan dapat direferensikan di berkas konfigurasi maupun skrip.

## Subperintah {#subcommands}

### set {#set}

Menetapkan nilai rahasia. Pada terminal, nilai diminta melalui prompt bertopeng; ketika stdin disalurkan lewat pipe, input dari pipe menjadi nilainya (dikurangi satu baris baru di akhir).

```bash
xec secrets set <key> [options]
```

**Opsi:**
- `--value <value>` - Nilai rahasia. Terlihat di daftar proses saat perintah berjalan — utamakan menggunakan prompt atau stdin.

**Contoh:**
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

Mengambil nilai rahasia.

```bash
xec secrets get <key>
```

**Contoh:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Menampilkan semua kunci rahasia (nilainya tidak pernah ditampilkan).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` menghasilkan `{ "secrets": [...], "total": n }`, dan berfungsi baik ditulis pada subperintah maupun pada grup — `secrets list -o json` dan `secrets -o json list` merupakan permintaan yang sama. (Semua flag standar tidak tersedia di sini hingga versi 0.10.2: perintah ini sebelumnya membangun parser sendiri dan menjawab "unknown option" terhadap `-o`.)

**Contoh:**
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

Menghapus sebuah rahasia.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Opsi:**
- `-f, --force` - Lewati prompt konfirmasi

**Contoh:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Menghasilkan rahasia acak.

```bash
xec secrets generate <key> [options]
```

**Opsi:**
- `-l, --length <length>` - Panjang rahasia (default: 32)
- `-f, --force` - Timpa rahasia yang sudah ada tanpa konfirmasi

**Contoh:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Mengekspor rahasia (PERINGATAN: menghasilkan teks biasa).

```bash
xec secrets export [options]
```

**Opsi:**
- `-f, --format <format>` - Format keluaran: json, env (default: json)
- `--force` - Lewati peringatan konfirmasi

**Contoh:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Mengimpor rahasia dari berkas atau stdin.

```bash
xec secrets import [options]
```

**Opsi:**
- `-f, --file <file>` - Berkas masukan (menggunakan stdin jika tidak diberikan)
- `--format <format>` - Format masukan: json, env (default: json)

**Contoh:**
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

## Mode Interaktif {#interactive-mode}

Saat dipanggil tanpa argumen, perintah secrets masuk ke mode interaktif:

```bash
xec secrets
```

Mode interaktif menyediakan antarmuka berbasis menu untuk semua operasi rahasia dengan prompt keamanan dan validasi yang ditingkatkan. Mode ini memerlukan terminal; dalam pipe atau CI, perintah akan keluar dengan galat yang menyebutkan subperintah yang perlu digunakan sebagai gantinya.

## Penggunaan Non-Interaktif {#non-interactive-use}

Ketika stdout bukan terminal (pipe, CI, `NO_COLOR`), keluaran hanya berupa baris teks biasa — tanpa spinner, bingkai, atau warna — sehingga substitusi perintah menangkap nilai yang bersih:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Pesan status dikirim ke stderr. Apa pun yang memerlukan prompt — konfirmasi `delete` dan `export`, serta `generate` di atas kunci yang sudah ada — akan menolak tanpa `--force` alih-alih menggantung.

## Penyimpanan Rahasia {#secret-storage}

### Enkripsi {#encryption}

Rahasia dienkripsi menggunakan enkripsi standar industri:

- **Algoritma**: AES-256-GCM
- **Derivasi kunci**: scrypt, yang bersifat memory-hard sehingga tahan terhadap serangan GPU yang tidak dapat ditangani oleh PBKDF2
- **Salt**: Unik per rahasia
- **IV**: Unik per rahasia

### Lokasi Penyimpanan {#storage-location}

Rahasia menjadi milik proyek tempat ia digunakan. Penyimpanannya berada di sebelah konfigurasi:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — Ditulis pada penggunaan pertama; mengecualikan seluruh direktori
- `.index.json` — Kunci mana yang ada, bukan nilainya
- `<sha256>.secret` — Satu catatan terenkripsi per kunci, mode 0600
:::
`.gitignore` sengaja ditempatkan di dalam penyimpanan. Rahasia berada di working tree, hanya satu `git add -A` dari terpublikasi, dan kredensial dalam riwayat repositori tidak hilang hanya dengan menghapus berkasnya belakangan — sehingga penyimpanan mengecualikan dirinya sendiri alih-alih bergantung pada siapa pun yang sempat memikirkannya sebelum commit pertama. Jika Anda menyunting berkas tersebut, versi Anda tetap dipertahankan.

Penyimpanan di bawah `~/.xec/secrets/` dari versi sebelumnya tidak dibaca maupun dipindahkan. `xec secrets` memberitahukan hal ini satu kali, beserta perintah untuk menyalin apa yang Anda inginkan:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Dukungan Penyedia {#provider-support}

Tiga penyedia telah diimplementasikan:

- **local** (default): berkas terenkripsi, seperti di atas
- **env**: membaca dari lingkungan proses; berguna di CI, di mana platform sudah menyimpan rahasia
- **git**: catatan terenkripsi yang di-commit bersama kode, untuk tim yang membagikannya dengan cara tersebut

`vault`, `1password`, `aws-secrets` dan `dotenv` merupakan nama yang dikenali tetapi belum diimplementasikan. Mengonfigurasikannya menghasilkan galat alih-alih fallback diam-diam ke `local` — fallback akan membuat Anda mengira nilai Anda berada di tempat yang sebenarnya tidak digunakan.

## Menggunakan Rahasia {#using-secrets}

### Di baris perintah {#on-the-command-line}

`secret://name` pada `--env` membaca nilainya di sini dan mengirimkannya melalui lingkungan proses jarak jauh:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Jika ditulis secara harfiah — `-e PGPASSWORD=hunter2` — nilainya berada di riwayat shell Anda, di log mana pun yang menggemakan pemanggilan, dan di `ps` pada sisi tujuan. Sebuah referensi tidak pernah menjadi bagian dari baris perintah sama sekali: SSH, docker, dan kubectl masing-masing mengirimkan lingkungan secara out of band.

Nilainya juga didaftarkan pada masker sebelum dikirim, sehingga disensor pada gema perintah, keluaran yang dialirkan, event, dan pesan galat meskipun perintah mencetaknya:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Referensi ke kunci yang tidak dimiliki penyimpanan mana pun gagal sebelum apa pun berjalan di mana pun, sambil menyebutkan nama kuncinya.

## Menggunakan Rahasia dalam Konfigurasi {#using-secrets-in-configuration}

### Interpolasi Variabel {#variable-interpolation}

Mereferensikan rahasia di berkas konfigurasi:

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

### Parameter Tugas {#task-parameters}

Menggunakan rahasia dalam definisi tugas:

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

### Akses Skrip {#script-access}

Mengakses rahasia dalam skrip:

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

## Validasi Rahasia {#secret-validation}

### Format Kunci {#key-format}

Kunci rahasia harus mengikuti aturan tertentu:

- Dimulai dengan huruf (A-Z, a-z)
- Hanya berisi huruf, angka, tanda hubung, titik, dan garis bawah
- Contoh: `API_KEY`, `database.password`, `jwt-secret`

### Batasan Nilai {#value-constraints}

- Panjang minimum: 1 karakter
- Panjang maksimum: 64KB
- Mendukung data biner (dikodekan base64)
- Pengkodean teks UTF-8

## Format Ekspor {#export-formats}

### Format JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Format Environment {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Catatan: Format environment memberi awalan `SECRET_` pada kunci dan mengubahnya ke huruf kapital dengan garis bawah.

## Format Impor {#import-formats}

### Impor JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Impor Environment {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Praktik Terbaik Keamanan {#security-best-practices}

### Pembuatan Rahasia {#secret-creation}

1. **Gunakan mode interaktif** untuk masukan rahasia (menghindari riwayat shell)
2. **Hasilkan rahasia acak** jika memungkinkan
3. **Gunakan nama yang bermakna** yang menunjukkan tujuannya
4. **Rotasi rahasia secara berkala**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Penggunaan Rahasia {#secret-usage}

1. **Jangan pernah mencatat nilai rahasia ke log**
2. **Gunakan variabel lingkungan** di dalam proses
3. **Batasi cakupan rahasia** hanya pada komponen yang memerlukannya
4. **Audit akses rahasia**

### Keamanan Penyimpanan {#storage-security}

1. **Cadangkan secara berkala** penyimpanan rahasia terenkripsi
2. **Simpan cadangan di lokasi yang aman**
3. **Rotasi kunci** untuk rahasia jangka panjang
4. **Pantau akses**

## Pencadangan dan Pemulihan {#backup-and-recovery}

### Pencadangan Manual {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Pemulihan {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Migrasi Antar Sistem {#migration-between-systems}

### Ekspor dari Sumber {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Impor ke Target {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

**Galat "Permission denied":**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Galat "Secret not found":**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Galat "Decryption failed":**
- Menunjukkan penyimpanan rahasia rusak atau kunci enkripsi salah
- Pulihkan dari cadangan jika tersedia
- Buat ulang rahasia jika diperlukan

### Mode Debug {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Pertimbangan Performa {#performance-considerations}

- **Caching**: Rahasia tidak di-cache secara default demi keamanan
- **Operasi batch**: Gunakan impor/ekspor untuk banyak rahasia
- **Penyimpanan jaringan**: Hindari sistem berkas jaringan untuk penyimpanan rahasia
- **Derivasi kunci**: Akses pertama mungkin lebih lambat karena PBKDF2

## Perintah Terkait {#related-commands}

- [config](config.md) - Mengelola konfigurasi dengan referensi rahasia
- [run](run.md) - Menjalankan skrip dengan akses rahasia
- [inspect](inspect.md) - Memeriksa konfigurasi (rahasia disamarkan)

## Konfigurasi {#configuration}

Perilaku rahasia dapat dikonfigurasi di `.xec/config.yaml`:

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

## Kode Keluar {#exit-codes}

- `0` - Berhasil
- `1` - Galat umum
- `2` - Argumen tidak valid
- `3` - Rahasia tidak ditemukan
- `4` - Galat enkripsi/dekripsi
- `5` - Galat izin
