---
title: "Ikhtisar Variabel"
description: "Memahami sistem variabel dalam konfigurasi Xec"
slug: "/id/docs/configuration/variables/overview"
locale: "id"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Ikhtisar Variabel {#variables-overview}

Variabel menyediakan nilai konfigurasi dinamis yang dapat digunakan kembali di seluruh konfigurasi Xec Anda. Variabel memungkinkan konfigurasi yang fleksibel dan DRY (Don't Repeat Yourself) yang beradaptasi dengan berbagai lingkungan dan konteks.

## Tipe Variabel {#variable-types}

### Variabel Sederhana {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### Variabel Kompleks {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## Interpolasi Variabel {#variable-interpolation}

### Interpolasi Dasar {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Variabel Bersarang {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### Akses Array {#array-access}

Elemen array diakses menggunakan notasi indeks bertitik (sintaks tanda kurung siku seperti `${servers[0]}` tidak didukung):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Sumber Variabel {#variable-sources}

### 1. Variabel Konfigurasi {#1-configuration-variables}

Didefinisikan di bagian `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Variabel Lingkungan {#2-environment-variables}

Mengakses lingkungan sistem:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Rahasia {#3-secrets}

Mengakses nilai aman:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Parameter Tugas {#4-task-parameters}

Mengakses parameter tugas:

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. Substitusi Perintah {#5-command-substitution}

`${cmd:command}` menjalankan perintah shell **pada waktu pemuatan konfigurasi** dan mensubstitusi stdout-nya yang telah dipangkas (trimmed):

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Pastikan perintah-perintah ini berjalan cepat — semuanya dieksekusi pada setiap pemuatan konfigurasi. Jika perintah gagal, pemuatan akan gagal dengan pesan kesalahan yang deskriptif. Output yang sudah diselesaikan tidak pernah ditulis kembali ke disk saat konfigurasi disimpan.

:::danger Konfigurasi yang menggunakan ini adalah kode yang dapat dieksekusi

Perintah tersebut dijalankan sebagai Anda, dengan kredensial Anda, setiap kali perintah xec
membaca berkas tersebut. Konfigurasi datang melalui `git clone` seperti hal lainnya,
jadi tanpa penjagaan, masuk ke sebuah direktori dan menjalankan `xec` akan langsung menjalankan
perintah milik pembuatnya.

Oleh karena itu, Xec menolak memuat konfigurasi yang berisi `${cmd:...}` sampai
Anda menyetujuinya, dan menampilkan apa yang akan dijalankan:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

Persetujuan dicatat berdasarkan **konten** berkas, sehingga mengeditnya akan meminta
persetujuan lagi — konfigurasi yang sudah disetujui tidak dapat diubah diam-diam menjadi
konfigurasi lain. `xec config trust --revoke` mencabutnya; `--list` menampilkan
semua yang telah disetujui.

Dalam pipeline yang menjalankan konfigurasi milik Anda sendiri, `XEC_TRUST_CONFIG=1` memberikan persetujuan
untuk proses tersebut tanpa mencatat apa pun. Tetapkan nilai ini hanya jika
konfigurasi tersebut benar-benar milik Anda.

Konfigurasi yang tidak menggunakan substitusi perintah tidak pernah dibatasi, dan tidak akan pernah
meminta konfirmasi.
:::

## Cakupan Variabel {#variable-scope}

### Cakupan Global {#global-scope}

Tersedia di mana saja:

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### Cakupan Profil {#profile-scope}

Menimpa variabel global:

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### Cakupan Tugas {#task-scope}

Tugas tidak memiliki bagian `vars:` sendiri — gunakan parameter tugas dengan nilai default untuk nilai lokal tugas:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Cakupan Langkah {#step-scope}

Output dari sebuah langkah dapat didaftarkan sebagai variabel untuk langkah-langkah berikutnya. Nilai yang terdaftar adalah **output langkah yang telah dipangkas sebagai string**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Nilai Default {#default-values}

Nilai default menggunakan titik dua biasa — semua karakter setelah `:` pertama adalah nilai default. Gaya Bash `:-` **tidak** didukung (dengan `${env.PORT:-8080}` nilai defaultnya secara harfiah adalah `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Referensi tanpa nilai default akan menggagalkan pemuatan konfigurasi jika tidak dapat diselesaikan:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Apa yang Dapat dan Tidak Dapat Dilakukan Interpolasi {#what-interpolation-can-and-cannot-do}

Interpolasi adalah **pencarian path (path lookup)**, bukan bahasa ekspresi. Tidak ada pemanggilan metode, aritmetika, atau ternary di dalam `${...}`:

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

Untuk nilai hasil komputasi, jalankan perintah shell pada waktu pemuatan dengan `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

Logika kondisional ditempatkan di klausa `when:` pada tugas (yang mendukung `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!`, dan tanda kurung) atau di dalam langkah skrip.

## Urutan Resolusi Variabel {#variable-resolution-order}

Sumber konfigurasi digabungkan dengan urutan ini — sumber yang lebih akhir menimpa sumber yang lebih awal:

1. **Default bawaan** - Prioritas terendah
2. **Konfigurasi global** - `~/.xec/config.yaml`
3. **Konfigurasi proyek** - `.xec/config.yaml` (atau `xec.yaml`)
4. **Berkas `XEC_CONFIG`** - Berkas tambahan yang dirujuk oleh variabel lingkungan
5. **Variabel lingkungan `XEC_*`** - misalnya `XEC_VARS_PORT=9000` menetapkan `vars.port`
6. **Profil aktif** - Dipilih melalui `XEC_PROFILE`; prioritas tertinggi

Parameter tugas (`${params.name}`) diberikan per pemanggilan dan diselesaikan di namespace-nya sendiri, di luar penggabungan ini.

## Escape Variabel {#escaping-variables}

Hanya urutan `${...}` yang diinterpolasi. Untuk menghasilkan literal `${...}`, lakukan escape dengan garis miring terbalik (backslash):

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Praktik Terbaik {#best-practices}

### 1. Gunakan Nama yang Deskriptif {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. Kelompokkan Variabel yang Terkait {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. Sediakan Nilai Default {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Dokumentasikan Variabel {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Validasi Sejak Dini {#5-validate-early}

Referensi tanpa nilai default akan menggagalkan pemuatan konfigurasi jika tidak dapat diselesaikan, sehingga nilai yang wajib ada akan langsung terdeteksi:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Masalah Umum {#common-issues}

### Referensi Melingkar {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Variabel Tidak Terdefinisi {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Ketidakcocokan Tipe {#type-mismatches}

Variabel yang menampung keseluruhan nilai mempertahankan tipe YAML-nya (angka, boolean, objek); variabel yang disematkan dalam string yang lebih panjang diubah menjadi string:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Debugging Variabel {#debugging-variables}

### Menampilkan Nilai yang Diselesaikan {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Langkah Selanjutnya {#next-steps}

- [Variabel Lingkungan](./environment.md) - Menggunakan variabel lingkungan

## Lihat Juga {#see-also}

- [Berkas Konfigurasi](../config-file.md) - Definisi variabel
- [Profil](../profiles/overview.md) - Variabel khusus profil
- [Praktik Terbaik](../advanced/best-practices.md) - Pola penggunaan variabel
