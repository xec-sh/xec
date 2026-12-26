---
title: "copy"
description: "대상 간에 파일 및 디렉터리를 복사합니다"
slug: "/ko/docs/commands/built-in/copy"
locale: "ko"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

대상(로컬, SSH 호스트, Docker 컨테이너, Kubernetes Pod) 간에 파일과 디렉터리를 복사합니다.

## 개요 {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## 설명 {#description}

`copy` 명령어는 Xec 환경 내 서로 다른 대상 간에 파일과 디렉터리를 전송합니다. 로컬 파일 시스템, SSH 호스트, Docker 컨테이너, Kubernetes Pod의 모든 조합 간 복사를 지원합니다.

## 인수 {#arguments}

- `<source>` - `[target:]path` 형식의 원본 경로
- `<destination>` - `[target:]path` 형식의 대상 경로

### 경로 형식 {#path-format}

경로는 다음과 같이 지정할 수 있습니다.
- `path` - 로컬 경로(상대 또는 절대 경로)
- `local:path` - 명시적 로컬 경로
- `hosts.name:path` - SSH 호스트 경로
- `containers.name:path` - Docker 컨테이너 경로
- `pods.name:path` - Kubernetes Pod 경로

## 옵션 {#options}

### 공통 옵션 {#common-options}

- `-o, --output <format>` - 출력 형식: `text`(기본값), `json`, `yaml`, `csv`
- `-c, --config <path>` - 구성 파일 경로

### 일반 옵션 {#general-options}

- `-p, --profile <profile>` - 사용할 구성 프로필
- `-i, --interactive` - 파일과 옵션을 선택하기 위한 대화형 모드
- `-r, --recursive` - 디렉터리를 재귀적으로 복사
- `--preserve` - 파일 속성(타임스탬프, 권한) 유지
- `-f, --force` - 기존 파일 강제 덮어쓰기
- `--parallel` - 여러 파일을 병렬로 복사
- `--max-concurrent <n>` - 최대 동시 복사 작업 수(기본값: 4)
- `-v, --verbose` - 상세 출력 활성화
- `-q, --quiet` - 출력 억제
- `--dry-run` - 실행하지 않고 복사 작업 미리 보기

## 예제 {#examples}

### 기본 파일 복사 {#basic-file-copy}

로컬에서 원격으로 단일 파일 복사:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### 디렉터리 복사 {#directory-copy}

`-r` 플래그를 사용하여 전체 디렉터리 복사:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### 다중 대상 {#multiple-targets}

와일드카드를 사용하여 여러 대상에서/대상으로 복사:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### 교차 대상 복사 {#cross-target-copy}

서로 다른 대상 유형 간 직접 복사:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### 고급 사용법 {#advanced-usage}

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

## 패턴 및 와일드카드 {#patterns-and-wildcards}

`copy` 명령어는 다양한 패턴 매칭을 지원합니다.

- `*` - 임의의 문자와 일치
- `?` - 단일 문자와 일치
- `{a,b,c}` - 중괄호 확장
- `**` - 재귀적 일치(경로에 사용 시)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## 대상 확인 {#target-resolution}

대상은 `.xec/config.yaml`에서 확인됩니다.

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

## 성능 고려 사항 {#performance-considerations}

- 다중 파일 작업에는 `--parallel`을 사용합니다
- 네트워크 용량에 따라 `--max-concurrent`를 조정합니다
- 대용량 파일은 메모리에 로드되지 않고 스트리밍됩니다
- 장시간 작업에는 진행률 표시가 제공됩니다

## 오류 처리 {#error-handling}

이 명령어는 일반적인 오류를 우아하게 처리합니다.

- 원본 파일을 찾을 수 없음
- 대상 권한 거부됨
- 네트워크 연결 문제
- 대상에 접근할 수 없음
- 디스크 공간 부족 문제

자세한 오류 정보를 보려면 `-v, --verbose`를 사용합니다.

## 보안 참고 사항 {#security-notes}

- 비밀번호보다 SSH 키 인증이 권장됩니다
- `--preserve`로 파일 권한이 유지됩니다
- 실패 시 임시 파일이 정리됩니다
- 상세(verbose) 모드에서 민감한 데이터는 로깅되지 않습니다

## 관련 명령어 {#related-commands}

- [on](on.md) - SSH 호스트에서 명령 실행
- [in](in.md) - 컨테이너/Pod에서 명령 실행
- [watch](watch.md) - 파일 변경 사항 감시

## 구성 {#configuration}

명령어 기본값은 `.xec/config.yaml`에서 설정할 수 있습니다.

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## 종료 코드 {#exit-codes}

- `0` - 성공
- `1` - 일반 오류
- `2` - 잘못된 인수
- `3` - 원본을 찾을 수 없음
- `4` - 대상 오류
- `5` - 네트워크 오류
