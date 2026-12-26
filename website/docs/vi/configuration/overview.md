---
title: "Tổng quan cấu hình"
description: "Chọn phần nào thuộc về cấu hình, script và lệnh dự án gốc"
slug: "/vi/docs/configuration/overview"
locale: "vi"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Tổng quan cấu hình {#configuration-overview}

Sử dụng `.xec/config.yaml` để đặt tên các target thực thi, kết hợp các task có
thể lặp lại và chọn các giá trị đặc thù theo môi trường. Giữ logic ứng dụng có
rẽ nhánh trong các script TypeScript. Hãy cấp cho một thao tác lệnh dự án gốc
(native project command) riêng khi nó cần các tùy chọn được xác thực, tài liệu
trợ giúp tự sinh và giao diện rõ ràng cho người vận hành.

Cấu hình mô tả các lệnh cần thực thi. Nó không liên tục đối chiếu điều chỉnh hạ
tầng, tự tìm quy trình rollback hay chứng minh rằng một lần triển khai từ xa đã
hoàn tất. Một quy trình triển khai phải tự định nghĩa các thao tác đó và xác
minh kết quả của chúng. Omnitron sở hữu vòng đời của các ứng dụng do Omnitron
quản lý.

## Bắt đầu với một task chạy được {#quick-start-example}

Tạo `.xec/config.yaml` trong một dự án cùng với [CLI đã được ghim phiên bản](../introduction/installation.md):

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

Hai task đầu tiên là các thao tác độc lập. `check` kết hợp chúng theo thứ tự;
một lỗi sẽ dừng chuỗi trừ khi task khai báo tường minh chính sách khác. Thông
điệp truyền vào là dữ liệu của tiến trình, không phải một đoạn mã lệnh shell.

## Chọn bên sở hữu cho từng mối quan tâm {#key-concepts}

| Mối quan tâm | Cấu hình hoặc API |
| --- | --- |
| Nơi một lệnh được thực thi | `targets` và trường `target` của task |
| Lệnh lặp lại hoặc các bước có thứ tự | `tasks` |
| Các giá trị được chia sẻ bởi các task | `vars` |
| Ghi đè theo môi trường được đặt tên | `profiles` |
| Thông tin xác thực | Secret provider đã triển khai và tham chiếu secret |
| Giá trị mặc định cho một lệnh CLI hiện có | `commands.<canonical-name>` |
| Rẽ nhánh, dữ liệu định kiểu, khôi phục tùy chỉnh | `.xec/scripts/*.ts` và các API Core/Ops |
| Giao diện vận hành đặc thù cho dự án | `.xec/commands/*.ts` hoặc `.js` |

Một script chạy cục bộ; các lời gọi `$` bên trong nó sẽ chọn engine thực thi
cục bộ hoặc từ xa. Việc nạp một script không tương đương với việc tải toàn bộ
JavaScript runtime của nó lên một target. Xec có thể gọi Turbo để tận dụng đồ
thị phụ thuộc gói và bộ nhớ đệm build hiện có; các task YAML không thay thế
đồ thị gói của Turbo.

## Hệ thống phân cấp cấu hình {#configuration-hierarchy}

Trình quản lý hợp nhất các nguồn sau theo thứ tự ưu tiên từ thấp đến cao:

1. Cơ sở mặc định dùng chung tích hợp sẵn.
2. Tệp toàn cục `~/.xec/config.yaml`, hoặc `$XEC_HOME_DIR/config.yaml`.
3. Tệp dự án được tự động phát hiện, hoặc tệp được chọn tường minh qua tùy chọn `--config` được hỗ trợ.
4. Một tệp bổ sung được chỉ định bởi `XEC_CONFIG`.
5. Các giá trị ghi đè theo đường dẫn từ biến môi trường `XEC_*`.
6. Profile được chọn, bao gồm các giá trị kế thừa của nó.

Các đối tượng được hợp nhất đệ quy; các mảng bị thay thế hoàn toàn. Tham số
task được truyền cho một lần gọi và có không gian tên `${params.name}` riêng.
Chúng không phải là tầng cấu hình thứ bảy.

Mỗi dấu gạch dưới trong giá trị ghi đè từ biến môi trường ngăn cách một phân
đoạn đường dẫn: `XEC_VARS_APP_NAME=service` đặt giá trị cho `vars.app.name`,
không phải `vars.app_name`. Các giá trị từ nguồn này là chuỗi. Một profile có
mức độ ưu tiên cao hơn tầng môi trường này nên có thể thay thế lại giá trị đó.

## Tổ chức dự án {#file-structure}

:::filetree{title="Tự động hóa dự án"}
- `.xec/`
  - `config.yaml` — Target, task và các giá trị tái sử dụng
  - `profiles/`
    - `staging.yaml` — Một profile tách riêng tùy chọn
  - `scripts/`
    - `check.ts` — Điều phối có định kiểu
  - `commands/`
    - `deploy.ts` — Đăng ký và cài đặt lệnh gốc
- `package.json` — Dependency Xec được ghim và các bí danh task quen thuộc
- `pnpm-lock.yaml` — Phân giải dependency chính xác
:::

Hãy commit cấu hình và tệp lockfile. Giữ thông tin xác thực trong secret
provider hoặc môi trường tiến trình, không đưa vào ví dụ, tham số task hay hệ
thống quản lý mã nguồn.

## Xác thực trước khi thực thi {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

Việc xác thực giúp phát hiện các lỗi cấu hình và lỗi định nghĩa task. Nó không
kết nối tới mọi host đã khai báo, không xác minh quyền từ xa hay thực thi mọi
script. Một lượt kiểm tra lược đồ thành công là bằng chứng chuẩn bị, không phải
biên nhận triển khai.

`${cmd:...}` chạy mã trong khi nạp cấu hình và do đó đòi hỏi sự tin cậy đối
với chính tệp đã được rà soát. Hãy ưu tiên cấu hình dạng giá trị chữ kết hợp
một task tường minh khi một phép quan sát có thể chậm, thất bại hoặc gây ra tác
động.

:::note Phạm vi phiên bản
Các hướng dẫn này mô tả Xec 0.13.0. Giá trị mặc định của lệnh sử dụng lược đồ
CLI đã đăng ký, `doctor` xác thực các thay đổi đề xuất, và công cụ tạo khung
(scaffolding) sinh ra các task và profile được hỗ trợ. Xem [xác thực cấu hình](./advanced/validation.md)
để biết giới hạn trình nạp còn tồn đọng và bước kiểm tra nghiêm ngặt tường minh.
:::

## Xem thêm {#see-also}

- [Tham khảo tệp cấu hình](./config-file.md)
- [Target](./targets/overview.md)
- [Task cơ bản](./tasks/simple-tasks.md)
- [Profile](./profiles/overview.md)
- [Lệnh dự án gốc](../commands/custom/creating-commands.md)
