---
title: "docker"
description: "Xec CLI에서 Docker 컨테이너, 이미지, 네트워크 및 볼륨 관리"
slug: "/ko/docs/commands/built-in/docker"
locale: "ko"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Docker 컨테이너, 이미지, 네트워크 및 볼륨을 관리합니다.

## 개요 {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## 설명 {#description}

`docker` 명령은 컨테이너 수명 주기, 이미지 빌드, 네트워크, 볼륨, Compose, Swarm 및 한 줄로 시작할 수 있는 사전 구성된 개발 서비스(Redis, PostgreSQL, Kafka 등)와 같은 일반적인 Docker 작업을 래핑합니다.

Docker가 설치되어 있고 데몬이 실행 중이어야 합니다.

## 전역 옵션 {#global-options}

- `-o, --output <format>` - 출력 형식: `text` (기본값), `json`, `yaml`, `csv`
- `-c, --config <path>` - 구성 파일 경로
- `--dry-run` - 실제로 실행하지 않고 작업 미리 보기

## 하위 명령 {#subcommands}

### 컨테이너 {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` - 새 컨테이너 실행
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` - 실행 중인 컨테이너에서 명령 실행
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` - 컨테이너 중지 (`-t, --time <seconds>`, 기본값 10)
- `remove [options] <containers...>` - 컨테이너 제거 (`-f, --force`); 별칭 `rm`
- `logs [options] <container>` - 로그 보기 (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### 이미지 {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` - Dockerfile에서 이미지 빌드
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` - 레지스트리에서 이미지 풀(pull)
- `remove [options] <images...>` - 이미지 제거 (`-f, --force`); 별칭 `rmi`
- `list` - 이미지 목록 표시; 별칭 `ls`

### 사전 구성된 서비스 {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

한 줄로 실행하는 개발 서비스입니다. 각 서비스는 `-p, --port`, `-n, --name`, `--version <tag>`, `--persistent`, `--data-path <path>` 옵션을 지원하며, 서비스별 전용 플래그는 아래에 나열되어 있습니다.

`--persistent`만 지정해도 충분합니다. `--data-path`가 없으면 데이터는 컨테이너 이름에서 파생된 명명된(named) Docker 볼륨에 저장되며, 컨테이너가 삭제된 후에도 유지됩니다. 서비스를 제거해도 사용자가 지정한 데이터 경로와 볼륨은 보존됩니다. Redis 클러스터는 해당 인스턴스가 생성한 네트워크만 제거하며, 기존 공유 네트워크는 유지됩니다. 중지 또는 제거 작업이 실패하면 불완전한 시작 과정에서 남은 노드를 포함하여 실패로 보고됩니다.

Redis 클러스터 시작 시 반환하기 전에 모든 노드와 예상 멤버십을 확인합니다. 저장된 노드를 재시작할 때는 다른 클러스터 생성 명령을 실행하는 대신 기존 클러스터 구성을 보존합니다.

SSH 프리셋은 명령 실행 및 파일 전송에 Core SSH/SFTP 트랜스포트를 사용합니다. 프로그래밍 방식의 `connection` 옵션은 `knownHostsPath`와 `hostKeyChecking`을 포함하여 일반 SSH 대상과 동일한 호스트 키 정책을 사용하며, 프리셋이 검증을 비활성화하거나 별도의 비밀번호 도우미를 호출하지 않습니다.


- `redis` - Redis (`--password`, `--config-path`)
- `postgres` - PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` - MySQL (`--password`, `--database`)
- `mongodb` - MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` - Redis 클러스터 (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` - Zookeeper를 포함한 Kafka (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` - RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` - Elasticsearch (`--single-node`). 단일 컨테이너는 단일 노드로만 실행할 수 있으므로 `--no-single-node`는 조용히 무시되지 않고 거부됩니다. 실제 클러스터를 구성하려면 Compose 파일이나 별도의 대상으로 노드를 정의하세요.
- `ssh` - 테스트용 SSH 서버 컨테이너 (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` - 사용 가능한 서비스 목록 표시; 별칭 `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` - 서비스 생성 및 시작 (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` - 서비스 중지 및 제거 (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### 네트워크 {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` - 네트워크 생성 (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` - 네트워크 제거; 별칭 `rm`

### 볼륨 {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` - 볼륨 생성 (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` - 볼륨 제거 (`-f, --force`); 별칭 `rm`

### Swarm {#swarm}

- `swarm init [options]` - Swarm 초기화 (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` - Swarm 탈퇴 (`-f, --force`)

### 단축 명령 {#shortcuts}

- `ps [options]` - 컨테이너 목록 표시 (`-a, --all`)
- `images` - 이미지 목록 표시
- `prune [options]` - 사용하지 않는 데이터 제거 (`-a, --all` 이미지 포함, `-v, --volumes`)
- `quick-start` - 대화형 서비스 시작 도우미

## 예제 {#examples}

### 컨테이너 및 이미지 {#containers-and-images}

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

### 개발 서비스 {#development-services}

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

### 정리 작업 {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## 관련 명령 {#related-commands}

- [in](./in.md) - 대상으로 선언된 컨테이너에서 명령 실행
- [logs](./logs.md) - 모든 대상에서 로그 스트리밍
- [copy](./copy.md) - 컨테이너와 파일 복사

## 참고 {#see-also}

- [Docker 대상](../../configuration/targets/docker-targets.md) - `.xec/config.yaml`에 컨테이너 선언
- [Docker 실행](../../targets/docker/overview.md) - Docker 어댑터 및 플루언트(fluent) API
