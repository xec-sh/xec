---
title: "docker"
description: "Quản lý container, image, network và volume Docker từ Xec CLI"
slug: "/vi/docs/commands/built-in/docker"
locale: "vi"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Quản lý container, image, network và volume Docker.

## Tóm tắt cú pháp {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Mô tả {#description}

Lệnh `docker` bọc các thao tác Docker phổ biến: vòng đời container, build image, network, volume, Compose, Swarm và một tập các dịch vụ phát triển được cấu hình sẵn (Redis, PostgreSQL, Kafka và nhiều dịch vụ khác) có thể khởi động chỉ với một dòng lệnh.

Docker phải được cài đặt và daemon phải đang chạy.

## Tùy chọn toàn cục {#global-options}

- `-o, --output <format>` - Định dạng đầu ra: `text` (mặc định), `json`, `yaml`, `csv`
- `-c, --config <path>` - Đường dẫn đến tệp cấu hình
- `--dry-run` - Xem trước thao tác mà không thực thi

## Lệnh con {#subcommands}

### Container {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - Chạy một container mới
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - Thực thi lệnh trong một container đang chạy
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - Dừng các container (`-t, --time <seconds>`, mặc định 10)
- `remove [options] <containers...>` - Xóa các container (`-f, --force`); bí danh `rm`
- `logs [options] <container>` - Xem nhật ký (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Image {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Build từ Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - Kéo image từ registry
- `remove [options] <images...>` - Xóa các image (`-f, --force`); bí danh `rmi`
- `list` - Liệt kê các image; bí danh `ls`

### Dịch vụ cấu hình sẵn {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Các dịch vụ phát triển chạy bằng một dòng lệnh. Mỗi dịch vụ đều nhận `-p, --port`,
`-n, --name`, `--version <tag>`, `--persistent` và `--data-path <path>`; các cờ
riêng theo từng dịch vụ được liệt kê bên dưới.

Chỉ riêng `--persistent` là đã đủ: nếu không có `--data-path`, dữ liệu sẽ được
lưu vào một Docker volume có tên suy ra từ tên container và tồn tại lâu hơn
container. Khi xóa một dịch vụ, đường dẫn dữ liệu và volume do người dùng cung
cấp sẽ được giữ lại. Cụm Redis chỉ xóa network do chính thực thể đó tạo ra;
network dùng chung đã tồn tại trước đó sẽ được giữ lại. Các thao tác dừng hoặc
xóa thất bại đều được báo cáo là lỗi, bao gồm cả các node còn sót lại từ quá
trình khởi động chưa hoàn tất.

Quá trình khởi động cụm Redis kiểm tra mọi node và danh sách thành viên dự kiến
trước khi trả về. Việc khởi động lại các node đã lưu sẽ bảo toàn cấu hình cụm
của chúng thay vì phát hành một lệnh tạo cụm khác.

Cấu hình mẫu SSH sử dụng transport Core SSH/SFTP cho các lệnh và truyền tệp.
Các tùy chọn `connection` theo lập trình của nó sử dụng cùng chính sách host-key
như các target SSH thông thường, bao gồm `knownHostsPath` và `hostKeyChecking`;
cấu hình mẫu không tắt xác minh hay gọi trình trợ giúp mật khẩu riêng.


- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Cụm Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Kafka kèm Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). Một container chỉ có thể chạy ở
  chế độ single node, vì vậy `--no-single-node` bị từ chối thay vì âm thầm bỏ qua;
  để chạy một cụm thực thụ, hãy mô tả các node trong tệp compose hoặc dưới dạng
  các target riêng biệt.
- `ssh` - Container máy chủ SSH phục vụ kiểm thử (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - Liệt kê các dịch vụ khả dụng; bí danh `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - Tạo và khởi động các dịch vụ (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - Dừng và xóa các dịch vụ (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Network {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - Tạo một network (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - Xóa một network; bí danh `rm`

### Volume {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - Tạo một volume (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - Xóa một volume (`-f, --force`); bí danh `rm`

### Swarm {#swarm}

- `swarm init [options]` - Khởi tạo một swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Rời khỏi swarm (`-f, --force`)

### Lối tắt {#shortcuts}

- `ps [options]` - Liệt kê các container (`-a, --all`)
- `images` - Liệt kê các image
- `prune [options]` - Xóa dữ liệu không còn sử dụng (`-a, --all` gồm cả image, `-v, --volumes`)
- `quick-start` - Trình khởi động dịch vụ tương tác

## Ví dụ {#examples}

### Container và Image {#containers-and-images}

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

### Dịch vụ phát triển {#development-services}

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

### Dọn dẹp hệ thống {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Lệnh liên quan {#related-commands}

- [in](./in.md) - Thực thi lệnh trong các container được khai báo làm target
- [logs](./logs.md) - Truyền luồng nhật ký từ bất kỳ target nào
- [copy](./copy.md) - Sao chép tệp đến và từ container

## Xem thêm {#see-also}

- [Target Docker](../../configuration/targets/docker-targets.md) - Khai báo container trong `.xec/config.yaml`
- [Thực thi Docker](../../targets/docker/overview.md) - Adapter Docker và API chuỗi lệnh mượt mà
