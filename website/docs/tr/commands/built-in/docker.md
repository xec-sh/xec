---
title: "docker"
description: "Xec CLI üzerinden Docker konteynerlerini, imajlarını, ağlarını ve birimlerini yönetin"
slug: "/tr/docs/commands/built-in/docker"
locale: "tr"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Docker konteynerlerini, imajlarını, ağlarını ve birimlerini yönetin.

## Söz Dizimi {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Açıklama {#description}

`docker` komutu yaygın Docker işlemlerini sarmalar: konteyner yaşam döngüsü, imaj derlemeleri, ağlar, birimler, Compose, Swarm ve tek satırda başlayan önceden yapılandırılmış bir dizi geliştirme hizmeti (Redis, PostgreSQL, Kafka ve diğerleri).

Docker kurulu olmalı ve daemon çalışıyor olmalıdır.

## Genel Seçenekler {#global-options}

- `-o, --output <format>` - Çıktı biçimi: `text` (varsayılan), `json`, `yaml`, `csv`
- `-c, --config <path>` - Yapılandırma dosyasının yolu
- `--dry-run` - İşlemleri yürütmeden önizleyin

## Alt Komutlar {#subcommands}

### Konteynerler {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Yeni bir konteyner çalıştırın
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Çalışan bir konteynerde komut yürütün
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Konteynerleri durdurun (`-t, --time <seconds>`, varsayılan 10)
- `remove [options] <containers...>` - Konteynerleri kaldırın (`-f, --force`); takma ad `rm`
- `logs [options] <container>` - Günlükleri görüntüleyin (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### İmajlar {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Bir Dockerfile'dan derleyin
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Bir kayıt defterinden (registry) imaj çekin
- `remove [options] <images...>` - İmajları kaldırın (`-f, --force`); takma ad `rmi`
- `list` - İmajları listeleyin; takma ad `ls`

### Önceden Yapılandırılmış Hizmetler {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Tek satırlık geliştirme hizmetleri. Her biri `-p, --port`, `-n, --name`,
`--version <tag>`, `--persistent` ve `--data-path <path>` seçeneklerini alır;
hizmete özel bayraklar aşağıdadır.

`--persistent` tek başına yeterlidir: `--data-path` olmadan veriler konteyner
adından türetilen ve konteynerden daha uzun ömürlü olan adlandırılmış bir Docker
birimine yazılır. Bir hizmeti kaldırmak kullanıcı tarafından sağlanan veri yollarını
ve birimleri korur. Bir Redis kümesi yalnızca o örnek tarafından oluşturulan ağı
kaldırır; mevcut bir paylaşılan ağ korunur. Başarısız durdurma veya kaldırma
işlemleri, tamamlanmamış bir başlatmadan kalan düğümler dahil olmak üzere hata
olarak bildirilir.

Redis kümesi başlatması, geri dönmeden önce her düğümü ve beklenen üyeliği kontrol
eder. Kaydedilmiş düğümleri yeniden başlatmak, yeni bir küme oluşturma komutu
vermek yerine küme yapılandırmalarını korur.

SSH ön ayarı, komutlar ve dosya aktarımı için Core SSH/SFTP aktarımını kullanır.
Programatik `connection` seçenekleri, `knownHostsPath` ve `hostKeyChecking` dahil
olmak üzere sıradan SSH hedefleriyle aynı ana bilgisayar anahtarı politikasını
kullanır; ön ayar doğrulamayı devre dışı bırakmaz veya ayrı bir parola yardımcısı
çağırmaz.


- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Redis kümesi (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Zookeeper ile Kafka (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Tek bir konteyner yalnızca
  tek düğüm olarak çalışabilir, bu nedenle `--no-single-node` sessizce yok sayılmak
  yerine reddedilir; gerçek bir küme için düğümleri bir compose dosyasında veya
  ayrı hedefler olarak tanımlayın.
- `ssh` - Test için SSH sunucu konteyneri (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Kullanılabilir hizmetleri listeleyin; takma ad `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Hizmetleri oluşturun ve başlatın (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Hizmetleri durdurun ve kaldırın (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Ağlar {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Bir ağ oluşturun (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Bir ağı kaldırın; takma ad `rm`

### Birimler {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Bir birim oluşturun (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Bir birimi kaldırın (`-f, --force`); takma ad `rm`

### Swarm {#swarm}

- `swarm init [options]` - Bir swarm başlatın (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Swarm'dan ayrılın (`-f, --force`)

### Kısayollar {#shortcuts}

- `ps [options]` - Konteynerleri listeleyin (`-a, --all`)
- `images` - İmajları listeleyin
- `prune [options]` - Kullanılmayan verileri kaldırın (`-a, --all` imajlar da dahil, `-v, --volumes`)
- `quick-start` - Etkileşimli hizmet başlatıcı

## Örnekler {#examples}

### Konteynerler ve İmajlar {#containers-and-images}

```bash
# Run a container with ports and a mounted volume
xec docker container run nginx:alpine -n web -p 8080:80 -v ./html:/usr/share/nginx/html -d

# Execute a command inside it
xec docker container exec web "nginx -t"

# Follow its logs
xec docker container logs web -f

# Build and tag an image
xec docker image build . -t my-app:latest

# Clean up
xec docker container stop web
xec docker container rm web
```

### Geliştirme Hizmetleri {#development-services}

```bash
# Redis on the default port
xec docker service redis

# PostgreSQL with a persistent data directory
xec docker service postgres --password secret --persistent --data-path ./pgdata

# A three-master Redis cluster
xec docker service redis-cluster --masters 3 --replicas 1

# See what is available
xec docker service list
```

### Compose {#compose-1}

```bash
xec docker compose up --build
xec docker compose down -v
```

### Bakım ve Temizlik {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## İlgili Komutlar {#related-commands}

- [in](./in.md) - Hedef olarak tanımlanan konteynerlerde komut yürütün
- [logs](./logs.md) - Herhangi bir hedeften günlük akışı izleyin
- [copy](./copy.md) - Konteynerlere ve konteynerlerden dosya kopyalayın

## Ayrıca Bakınız {#see-also}

- [Docker Hedefleri](../../configuration/targets/docker-targets.md) - `.xec/config.yaml` içinde konteyner tanımlama
- [Docker Yürütme](../../targets/docker/overview.md) - Docker bağdaştırıcısı ve akıcı API
