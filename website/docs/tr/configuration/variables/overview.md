---
title: "Değişkenlere Genel Bakış"
description: "Xec yapılandırmasındaki değişken sistemini anlama"
slug: "/tr/docs/configuration/variables/overview"
locale: "tr"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Değişkenlere Genel Bakış {#variables-overview}

Değişkenler, Xec yapılandırmanız boyunca yeniden kullanılabilen dinamik yapılandırma değerleri sağlar. Farklı ortamlara ve bağlamlara uyum sağlayan esnek, DRY (Kendini Tekrar Etme) yapılandırmalar oluşturmanıza olanak tanır.

## Değişken Türleri {#variable-types}

### Basit Değişkenler {#simple-variables}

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

### Karmaşık Değişkenler {#complex-variables}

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

## Değişken Enterpolasyonu {#variable-interpolation}

### Temel Enterpolasyon {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### İç İçe Değişkenler {#nested-variables}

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

### Dizi Erişimi {#array-access}

Dizi öğelerine nokta-dizin gösterimi ile erişilir (`${servers[0]}` gibi köşeli parantez sözdizimi desteklenmez):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Değişken Kaynakları {#variable-sources}

### 1. Yapılandırma Değişkenleri {#1-configuration-variables}

`vars` bölümünde tanımlanır:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Ortam Değişkenleri {#2-environment-variables}

Sistem ortamına erişim:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Gizli Bilgiler {#3-secrets}

Güvenli değerlere erişim:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Görev Parametreleri {#4-task-parameters}

Görev parametrelerine erişim:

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

### 5. Komut İkamesi {#5-command-substitution}

`${cmd:command}`, **yapılandırma yükleme zamanında** bir kabuk komutu çalıştırır ve kırpılmış stdout çıktısını yerine koyar:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Bu komutları hızlı tutun — her yapılandırma yüklemesinde çalışırlar. Komut başarısız olursa, yükleme açıklayıcı bir hatayla başarısız olur. Çözümlenen çıktı, yapılandırma kaydedildiğinde hiçbir zaman diske geri yazılmaz.

:::danger Bunu kullanan bir yapılandırma çalıştırılabilir koddur

Herhangi bir xec komutu dosyayı okuduğunda, komut sizin adınıza ve sizin kimlik bilgilerinizle çalışır. Bir yapılandırma da diğer her şey gibi `git clone` ile gelir; dolayısıyla bir denetim mekanizması olmasaydı, bir dizine girip `xec` çalıştırmak dosyanın yazarının komutlarını çalıştırırdı.

Bu nedenle Xec, siz onaylayana kadar `${cmd:...}` içeren bir yapılandırmayı yüklemeyi reddeder ve ne çalıştıracağını size gösterir:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

Onay dosyanın **içeriğine** göre kaydedilir; bu yüzden dosyayı düzenlemek yeniden onay ister — onaylanmış bir yapılandırma sessizce başka bir şeye dönüştürülemez. `xec config trust --revoke` onayı geri çeker; `--list` onaylanan her şeyi gösterir.

Size ait bir yapılandırmayı çalıştıran bir ardışık düzende (pipeline), `XEC_TRUST_CONFIG=1` herhangi bir şey kaydetmeden yalnızca o çalıştırma için onay verir. Bunu yalnızca yapılandırmanın size ait olduğu yerlerde ayarlayın.

Komut ikamesi kullanmayan yapılandırmalar hiçbir zaman engellenmez ve onay istemez.
:::

## Değişken Kapsamı {#variable-scope}

### Genel Kapsam {#global-scope}

Her yerde kullanılabilir:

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

### Profil Kapsamı {#profile-scope}

Genel değişkenleri geçersiz kılar:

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

### Görev Kapsamı {#task-scope}

Görevlerin kendi `vars:` bölümü yoktur — göreve yerel değerler için varsayılan değerlere sahip görev parametreleri kullanın:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Adım Kapsamı {#step-scope}

Bir adımın çıktısı, sonraki adımlar için bir değişken olarak kaydedilebilir. Kaydedilen değer, adımın **dize olarak kırpılmış çıktısıdır**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Varsayılan Değerler {#default-values}

Varsayılan değerler düz iki nokta üst üste kullanır — ilk `:` işaretinden sonraki her şey varsayılan değerdir. Bash tarzı `:-` desteklenmez (`${env.PORT:-8080}` ile varsayılan değer kelimenin tam anlamıyla `-8080` olur):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Varsayılanı olmayan bir referans çözümlenemediğinde yapılandırma yüklemesi başarısız olur:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Enterpolasyon Neleri Yapabilir ve Neleri Yapamaz {#what-interpolation-can-and-cannot-do}

Enterpolasyon bir ifade dili değil, bir **yol aramasıdır**. `${...}` içinde metot çağrıları, aritmetik işlemler veya üçlü (ternary) operatörler yoktur:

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

Hesaplanan değerler için yükleme zamanında `${cmd:...}` ile bir kabuk komutu çalıştırın:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

Koşullu mantık, görev `when:` yan tümcelerine (`==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` ve parantezleri destekler) veya betik adımlarına aittir.

## Değişken Çözümleme Sırası {#variable-resolution-order}

Yapılandırma kaynakları bu sırayla birleştirilir — sonraki kaynaklar öncekileri geçersiz kılar:

1. **Yerleşik varsayılanlar** - En düşük öncelik
2. **Genel yapılandırma** - `~/.xec/config.yaml`
3. **Proje yapılandırması** - `.xec/config.yaml` (veya `xec.yaml`)
4. **`XEC_CONFIG` dosyası** - Ortam değişkeni tarafından referans verilen ek dosya
5. **`XEC_*` ortam değişkenleri** - ör. `XEC_VARS_PORT=9000` değeri `vars.port` değişkenini ayarlar
6. **Etkin profil** - `XEC_PROFILE` ile seçilir; en yüksek öncelik

Görev parametreleri (`${params.name}`) her çağrıda sağlanır ve bu birleştirme dışında kendi ad alanında çözümlenir.

## Değişkenleri Kaçışlama {#escaping-variables}

Yalnızca `${...}` dizileri enterpole edilir. Değişmez bir `${...}` çıktısı almak için ters eğik çizgi ile kaçışlayın:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## En İyi Uygulamalar {#best-practices}

### 1. Açıklayıcı Adlar Kullanın {#1-use-descriptive-names}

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

### 2. İlgili Değişkenleri Gruplayın {#2-group-related-variables}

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

### 3. Varsayılan Değerler Sağlayın {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Değişkenleri Belgeleyin {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Erken Doğrulayın {#5-validate-early}

Varsayılanı olmayan referanslar çözümlenemediğinde yapılandırma yüklemesini başarısız kılar, böylece gerekli değerler hemen ortaya çıkar:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Yaygın Sorunlar {#common-issues}

### Döngüsel Referanslar {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Tanımsız Değişkenler {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Tür Uyuşmazlıkları {#type-mismatches}

Değerin tamamını tutan bir değişken YAML türünü (sayı, mantıksal değer, nesne) korur; daha uzun bir dizenin içine gömülen bir değişken ise dizeye dönüştürülür:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Değişkenlerde Hata Ayıklama {#debugging-variables}

### Çözümlenen Değerleri Göster {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Sonraki Adımlar {#next-steps}

- [Ortam Değişkenleri](./environment.md) - Ortam değişkenlerini kullanma

## Ayrıca Bakınız {#see-also}

- [Yapılandırma Dosyası](../config-file.md) - Değişken tanımlama
- [Profiller](../profiles/overview.md) - Profile özgü değişkenler
- [En İyi Uygulamalar](../advanced/best-practices.md) - Değişken kalıpları
