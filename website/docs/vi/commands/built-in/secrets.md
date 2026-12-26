---
title: "Lệnh secrets"
description: "Quản lý secret an toàn từ CLI"
slug: "/vi/docs/commands/built-in/secrets"
locale: "vi"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Quản lý an toàn các secret và dữ liệu cấu hình nhạy cảm.

## Cú pháp {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Mô tả {#description}

Lệnh `secrets` cung cấp khả năng lưu trữ và quản lý an toàn cho dữ liệu nhạy cảm như mật khẩu, API key, token và chứng chỉ. Các secret được mã hóa khi lưu trữ và có thể được tham chiếu trong các tệp cấu hình cũng như script.

## Các lệnh con {#subcommands}

### set {#set}

Thiết lập giá trị cho một secret. Trên terminal, giá trị sẽ được yêu cầu nhập qua dấu nhắc ẩn ký tự; khi đầu vào được pipe qua stdin, dữ liệu từ stdin sẽ trở thành giá trị (loại bỏ một ký tự xuống dòng ở cuối).

```bash
xec secrets set <key> [options]
```

**Tùy chọn:**
- `--value <value>` - Giá trị secret. Giá trị này sẽ hiển thị trong danh sách tiến trình khi lệnh đang chạy — nên ưu tiên dùng dấu nhắc nhập liệu hoặc stdin.

**Ví dụ:**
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

Truy xuất giá trị của một secret.

```bash
xec secrets get <key>
```

**Ví dụ:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Liệt kê tất cả các khóa secret (không bao giờ hiển thị giá trị).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` trả về `{ "secrets": [...], "total": n }`, và hoạt động dù đặt ở lệnh con hay ở nhóm lệnh — `secrets list -o json` và `secrets -o json list` đều cho cùng một kết quả. (Mọi cờ chuẩn trước bản 0.10.2 đều bị thiếu ở đây: lệnh này từng tự xây dựng trình phân tích riêng và báo "unknown option" với `-o`.)

**Ví dụ:**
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

Xóa một secret.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Tùy chọn:**
- `-f, --force` - Bỏ qua dấu nhắc xác nhận

**Ví dụ:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Tạo một secret ngẫu nhiên.

```bash
xec secrets generate <key> [options]
```

**Tùy chọn:**
- `-l, --length <length>` - Độ dài secret (mặc định: 32)
- `-f, --force` - Ghi đè secret hiện có mà không cần xác nhận

**Ví dụ:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Xuất các secret (CẢNH BÁO: xuất ra văn bản thuần).

```bash
xec secrets export [options]
```

**Tùy chọn:**
- `-f, --format <format>` - Định dạng đầu ra: json, env (mặc định: json)
- `--force` - Bỏ qua cảnh báo xác nhận

**Ví dụ:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Nhập các secret từ tệp hoặc stdin.

```bash
xec secrets import [options]
```

**Tùy chọn:**
- `-f, --file <file>` - Tệp đầu vào (dùng stdin nếu không cung cấp)
- `--format <format>` - Định dạng đầu vào: json, env (mặc định: json)

**Ví dụ:**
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

## Chế độ tương tác {#interactive-mode}

Khi được gọi không có tham số, lệnh `secrets` sẽ vào chế độ tương tác:

```bash
xec secrets
```

Chế độ tương tác cung cấp giao diện dạng menu cho mọi thao tác với secret cùng các bước xác thực và dấu nhắc bảo mật nâng cao. Chế độ này cần một terminal; trong pipe hoặc CI, lệnh sẽ thoát với thông báo lỗi chỉ rõ các lệnh con cần dùng thay thế.

## Sử dụng không tương tác {#non-interactive-use}

Khi stdout không phải là terminal (pipe, CI, `NO_COLOR`), đầu ra chỉ gồm các dòng văn bản thuần — không có spinner, khung viền hay màu sắc — để command substitution thu được giá trị sạch sẽ:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Các thông báo trạng thái được ghi ra stderr. Mọi thao tác cần xác nhận — xác nhận cho `delete` và `export`, hay `generate` ghi đè lên khóa đã tồn tại — sẽ từ chối thực hiện nếu thiếu `--force` thay vì bị treo.

## Lưu trữ Secret {#secret-storage}

### Mã hóa {#encryption}

Các secret được mã hóa bằng chuẩn mã hóa công nghiệp:

- **Thuật toán**: AES-256-GCM
- **Dẫn xuất khóa**: scrypt, thuật toán tiêu tốn nhiều bộ nhớ giúp chống lại các cuộc tấn công bằng GPU mà PBKDF2 không chống được
- **Salt**: Duy nhất cho mỗi secret
- **IV**: Duy nhất cho mỗi secret

### Vị trí lưu trữ {#storage-location}

Các secret thuộc về dự án nơi chúng được sử dụng. Kho lưu trữ nằm ngay cạnh tệp cấu hình:

:::filetree{title="<project>/.xec/secrets/"}
- `.gitignore` — Được tạo trong lần sử dụng đầu tiên; loại trừ toàn bộ thư mục này khỏi Git
- `.index.json` — Lưu danh sách các khóa hiện có, không lưu giá trị
- `<sha256>.secret` — Một bản ghi được mã hóa cho mỗi khóa, quyền truy cập 0600
:::
Tệp `.gitignore` được đặt có chủ đích bên trong kho lưu trữ. Secret nằm trong cây làm việc, chỉ cách việc bị công khai đúng một lệnh `git add -A`, và một thông tin xác thực lỡ lọt vào lịch sử repository sẽ không biến mất chỉ bằng cách xóa tệp sau đó — vì vậy kho lưu trữ tự loại trừ chính nó thay vì trông chờ ai đó nhớ làm việc này trước lần commit đầu tiên. Nếu bạn tự chỉnh sửa tệp đó, nội dung của bạn sẽ được giữ nguyên.

Kho lưu trữ dưới `~/.xec/secrets/` từ phiên bản cũ hơn sẽ không được đọc hoặc tự động di chuyển. `xec secrets` sẽ thông báo một lần về việc này, kèm lệnh để sao chép những gì bạn muốn:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Hỗ trợ Provider {#provider-support}

Hiện có ba provider đã được triển khai:

- **local** (mặc định): các tệp mã hóa như mô tả ở trên
- **env**: đọc từ biến môi trường của tiến trình; hữu ích trong CI, nơi nền tảng đã nắm giữ sẵn các secret
- **git**: các bản ghi mã hóa được commit cùng với mã nguồn, dành cho các nhóm chia sẻ theo cách đó

`vault`, `1password`, `aws-secrets` và `dotenv` là các tên được nhận diện nhưng chưa được triển khai. Nếu cấu hình một trong số này, hệ thống sẽ báo lỗi thay vì âm thầm quay về `local` — việc tự động chuyển hướng âm thầm có thể khiến bạn lầm tưởng dữ liệu của mình đang được lưu ở nơi khác.

## Sử dụng Secret {#using-secrets}

### Trên dòng lệnh {#on-the-command-line}

`secret://name` trong `--env` sẽ đọc giá trị tại máy cục bộ và truyền nó vào môi trường của tiến trình từ xa:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Nếu viết trực tiếp giá trị thô — `-e PGPASSWORD=hunter2` — giá trị sẽ bị lưu trong lịch sử shell, trong mọi bản log ghi lại lệnh gọi và hiển thị trong `ps` ở phía máy đích. Ngược lại, một tham chiếu secret không bao giờ trở thành một phần của dòng lệnh: SSH, docker và kubectl đều truyền biến môi trường qua kênh riêng (out of band).

Giá trị cũng được đăng ký với bộ che giấu (masker) trước khi được truyền đi, do đó nó sẽ bị ẩn trong các dòng lặp lệnh, đầu ra stream, sự kiện và thông báo lỗi ngay cả khi lệnh tự in nó ra:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Tham chiếu đến một khóa không tồn tại ở đâu cả sẽ thất bại ngay trước khi bất kỳ thứ gì được thực thi, kèm tên của khóa đó.

## Sử dụng Secret trong Cấu hình {#using-secrets-in-configuration}

### Nội suy biến {#variable-interpolation}

Tham chiếu secret trong các tệp cấu hình:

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

### Tham số Task {#task-parameters}

Sử dụng secret trong định nghĩa task:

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

### Truy cập từ Script {#script-access}

Truy cập secret trong các script:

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

## Kiểm chứng Secret {#secret-validation}

### Định dạng khóa {#key-format}

Khóa secret phải tuân theo các quy tắc cụ thể:

- Bắt đầu bằng một chữ cái (A-Z, a-z)
- Chỉ chứa chữ cái, chữ số, dấu gạch ngang, dấu chấm và dấu gạch dưới
- Ví dụ: `API_KEY`, `database.password`, `jwt-secret`

### Ràng buộc giá trị {#value-constraints}

- Độ dài tối thiểu: 1 ký tự
- Độ dài tối đa: 64KB
- Hỗ trợ dữ liệu nhị phân (mã hóa base64)
- Mã hóa văn bản UTF-8

## Định dạng Export {#export-formats}

### Định dạng JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Định dạng Environment {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Lưu ý: Định dạng Environment tự động thêm tiền tố `SECRET_` vào các khóa và chuyển sang chữ hoa với dấu gạch dưới.

## Định dạng Import {#import-formats}

### Nhập từ JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Nhập từ Environment {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Các phương pháp bảo mật tốt nhất {#security-best-practices}

### Tạo Secret {#secret-creation}

1. **Dùng chế độ tương tác** khi nhập secret (tránh lưu trong lịch sử shell)
2. **Tạo secret ngẫu nhiên** bất cứ khi nào có thể
3. **Dùng tên có ý nghĩa** thể hiện rõ mục đích
4. **Xoay vòng secret định kỳ**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Sử dụng Secret {#secret-usage}

1. **Không bao giờ ghi log giá trị secret**
2. **Dùng biến môi trường** bên trong các tiến trình
3. **Giới hạn phạm vi secret** chỉ cho các thành phần cần thiết
4. **Kiểm toán quyền truy cập secret**

### Bảo mật lưu trữ {#storage-security}

1. **Sao lưu định kỳ** kho lưu trữ secret đã mã hóa
2. **Lưu trữ bản sao lưu an toàn**
3. **Xoay vòng khóa** đối với các secret tồn tại lâu dài
4. **Giám sát truy cập**

## Sao lưu và Khôi phục {#backup-and-recovery}

### Sao lưu thủ công {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Khôi phục {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Di chuyển giữa các hệ thống {#migration-between-systems}

### Xuất từ hệ thống nguồn {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Nhập vào hệ thống đích {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Khắc phục sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

**Lỗi "Permission denied":**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Lỗi "Secret not found":**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Lỗi "Decryption failed":**
- Cho biết kho lưu trữ secret bị hỏng hoặc sai khóa giải mã
- Khôi phục từ bản sao lưu nếu có
- Tạo lại các secret nếu cần thiết

### Chế độ Debug {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Lưu ý về hiệu năng {#performance-considerations}

- **Bộ nhớ đệm**: Các secret mặc định không được cache vì lý do bảo mật
- **Thao tác hàng loạt**: Dùng import/export khi xử lý nhiều secret
- **Lưu trữ mạng**: Tránh dùng hệ thống tệp qua mạng để lưu trữ secret
- **Dẫn xuất khóa**: Lần truy cập đầu tiên có thể chậm hơn do PBKDF2

## Lệnh liên quan {#related-commands}

- [config](config.md) - Quản lý cấu hình với tham chiếu secret
- [run](run.md) - Thực thi script với quyền truy cập secret
- [inspect](inspect.md) - Kiểm tra cấu hình (các secret được che giấu)

## Cấu hình {#configuration}

Hành vi của secret có thể được cấu hình trong `.xec/config.yaml`:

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

## Mã thoát {#exit-codes}

- `0` - Thành công
- `1` - Lỗi chung
- `2` - Tham số không hợp lệ
- `3` - Không tìm thấy secret
- `4` - Lỗi mã hóa/giải mã
- `5` - Lỗi quyền truy cập
