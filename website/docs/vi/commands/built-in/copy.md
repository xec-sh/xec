---
title: "Lệnh copy"
description: "Sao chép tệp và thư mục giữa các đích thực thi"
slug: "/vi/docs/commands/built-in/copy"
locale: "vi"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# Lệnh copy {#copy}

Sao chép tệp và thư mục giữa các đích (máy cục bộ, máy chủ SSH, container Docker, pod Kubernetes).

## Cú pháp {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Mô tả {#description}

Lệnh `copy` truyền tải tệp và thư mục giữa các đích khác nhau trong môi trường Xec của bạn. Lệnh này hỗ trợ sao chép qua lại giữa bất kỳ tổ hợp nào của hệ thống tệp cục bộ, máy chủ SSH, container Docker và pod Kubernetes.

## Tham số {#arguments}

- `<source>` - Đường dẫn nguồn theo định dạng `[target:]path`
- `<destination>` - Đường dẫn đích theo định dạng `[target:]path`

### Định dạng đường dẫn {#path-format}

Đường dẫn có thể được chỉ định dưới dạng:
- `path` - Đường dẫn cục bộ (tương đối hoặc tuyệt đối)
- `local:path` - Đường dẫn cục bộ tường minh
- `hosts.name:path` - Đường dẫn trên máy chủ SSH
- `containers.name:path` - Đường dẫn trong container Docker
- `pods.name:path` - Đường dẫn trong pod Kubernetes

## Tùy chọn {#options}

### Tùy chọn chung {#common-options}

- `-o, --output <format>` - Định dạng đầu ra: `text` (mặc định), `json`, `yaml`, `csv`
- `-c, --config <path>` - Đường dẫn đến tệp cấu hình

### Tùy chọn tổng quát {#general-options}

- `-p, --profile <profile>` - Hồ sơ cấu hình cần sử dụng
- `-i, --interactive` - Chế độ tương tác để chọn tệp và các tùy chọn
- `-r, --recursive` - Sao chép thư mục theo đệ quy
- `--preserve` - Giữ nguyên các thuộc tính tệp (dấu thời gian, quyền truy cập)
- `-f, --force` - Buộc ghi đè lên các tệp đã tồn tại
- `--parallel` - Sao chép nhiều tệp song song
- `--max-concurrent <n>` - Số thao tác sao chép đồng thời tối đa (mặc định: 4)
- `-v, --verbose` - Bật đầu ra chi tiết
- `-q, --quiet` - Ẩn đầu ra
- `--dry-run` - Xem trước các thao tác sao chép mà không thực thi

## Ví dụ {#examples}

### Sao chép tệp cơ bản {#basic-file-copy}

Sao chép một tệp đơn lẻ từ máy cục bộ lên máy từ xa:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Sao chép thư mục {#directory-copy}

Sao chép toàn bộ thư mục với cờ `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Nhiều đích {#multiple-targets}

Sao chép từ/đến nhiều đích bằng ký tự đại diện:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Sao chép chéo giữa các loại đích {#cross-target-copy}

Sao chép trực tiếp giữa các loại đích khác nhau:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Sử dụng nâng cao {#advanced-usage}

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

## Mẫu khớp và ký tự đại diện {#patterns-and-wildcards}

Lệnh `copy` hỗ trợ nhiều kiểu khớp mẫu khác nhau:

- `*` - Khớp với bất kỳ chuỗi ký tự nào
- `?` - Khớp với một ký tự đơn lẻ
- `{a,b,c}` - Mở rộng dấu ngoặc nhọn
- `**` - Khớp đệ quy (khi dùng trong đường dẫn)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Phân giải đích {#target-resolution}

Các đích được phân giải từ tệp `.xec/config.yaml` của bạn:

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

## Lưu ý về hiệu năng {#performance-considerations}

- Sử dụng `--parallel` cho các thao tác nhiều tệp
- Điều chỉnh `--max-concurrent` dựa trên băng thông mạng
- Các tệp lớn được truyền theo luồng (stream), không nạp toàn bộ vào bộ nhớ
- Hiển thị tiến trình cho các thao tác kéo dài

## Xử lý lỗi {#error-handling}

Lệnh xử lý các lỗi phổ biến một cách rõ ràng:

- Không tìm thấy tệp nguồn
- Bị từ chối quyền ghi tại đích
- Sự cố kết nối mạng
- Không thể truy cập đích
- Thiếu dung lượng đĩa

Sử dụng `-v, --verbose` để xem thông tin lỗi chi tiết.

## Lưu ý bảo mật {#security-notes}

- Ưu tiên xác thực bằng khóa SSH hơn là mật khẩu
- Giữ nguyên quyền truy cập tệp với `--preserve`
- Tự động dọn dẹp các tệp tạm khi thất bại
- Dữ liệu nhạy cảm không bị ghi log trong chế độ chi tiết

## Các lệnh liên quan {#related-commands}

- [on](on.md) - Thực thi lệnh trên các máy chủ SSH
- [in](in.md) - Thực thi lệnh trong container/pod
- [watch](watch.md) - Theo dõi thay đổi tệp

## Cấu hình {#configuration}

Các giá trị mặc định của lệnh có thể được thiết lập trong `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Mã thoát {#exit-codes}

- `0` - Thành công
- `1` - Lỗi chung
- `2` - Tham số không hợp lệ
- `3` - Không tìm thấy nguồn
- `4` - Lỗi tại đích
- `5` - Lỗi mạng
