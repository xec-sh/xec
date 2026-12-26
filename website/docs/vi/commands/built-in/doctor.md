---
title: "Lệnh doctor"
description: "Kiểm tra môi trường nơi xec chạy"
slug: "/vi/docs/commands/built-in/doctor"
locale: "vi"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# Lệnh doctor {#doctor}

Báo cáo tình trạng của máy và dự án nơi xec chuẩn bị chạy.

## Cú pháp {#synopsis}

```bash
xec doctor [options]
```

## Mô tả {#description}

Mọi thứ mà lệnh này báo cáo đều từng là nguyên nhân gây ra lỗi khó hiểu ở một nơi khác: một Docker daemon chưa chạy, phiên bản Node quá cũ so với tính năng loại bỏ kiểu (type stripping) mà các tác vụ `.ts` dựa vào, một thư mục không chứa dự án nào, hoặc một kho lưu trữ bí mật (secret store) mà repository xung quanh sắp commit nhầm. Mỗi tình huống đó đều tạo ra lỗi ngay tại thời điểm sử dụng, được diễn đạt theo bất kỳ thao tác nào va phải nó đầu tiên — một lỗi hết thời gian chờ (timeout), lỗi khởi chạy tiến trình con, hay một lỗi phân tích cú pháp ở rất xa nguyên nhân gốc rễ.

Việc hỏi trực tiếp tiết kiệm chi phí hơn nhiều so với lần ngược từ dấu vết ngăn xếp (stack trace). Đối với một AI agent — vốn không thể tự nhìn vào máy — đây là cách duy nhất để biết những gì đang có sẵn trước khi chọn cách thực hiện một việc.

## Tùy chọn {#options}

- `--deep` - Cũng liên hệ với Docker daemon và đọc Kubernetes context hiện tại. Tùy chọn này bị bỏ qua theo mặc định vì cả hai thao tác đều có thể bị treo khi gặp cấu hình lỗi, trong khi việc tìm tệp nhị phân và hỏi phiên bản thì không.
- `-o, --output <format>` - `text` (mặc định), `json`, `yaml`, `csv`

## Ví dụ {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Kết quả đầu ra {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

Mỗi mục kiểm tra đều mang một **ID ổn định** — `runtime.node`, `tool.docker`, `project`, `secrets` — đây là trường mà một script nên dùng để đối chiếu. Tên hiển thị là dành cho người đọc và có thể được thay đổi câu chữ.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

Báo cáo chính là câu trả lời nên được xuất ra `stdout`; tổng kết cuối cùng được gửi ra `stderr` cùng với phần tường thuật còn lại.

Không có thông tin nào ở đây nêu tên hay in ra giá trị bí mật. Một bản chẩn đoán mà bạn phải che bớt dữ liệu trước khi dán vào issue thì không phải là một bản chẩn đoán đúng nghĩa.

## Mã thoát {#exit-codes}

- `0` - Không có mục kiểm tra nào thất bại. Cảnh báo không làm lệnh thất bại: chúng mô tả thành phần vắng mặt nhưng không phải lúc nào cũng cần thiết, do đó việc thiếu `kubectl` sẽ không chặn `xec doctor && ./deploy.sh` trên một máy không có cluster nào.
- `1` - Có ít nhất một mục kiểm tra thất bại.

## Các lệnh liên quan {#related-commands}

- [new](new.md) - Tạo dự án mà `doctor` báo là đang thiếu
- [secrets](secrets.md) - Kho lưu trữ mà `doctor` kiểm tra xem đã được loại trừ khỏi git hay chưa
