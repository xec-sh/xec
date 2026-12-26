---
title: "config"
description: "Kiểm tra và chỉnh sửa cấu hình dự án, đích thực thi, biến và tác vụ"
slug: "/vi/docs/commands/built-in/config"
locale: "vi"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` chỉnh sửa cấu hình dự án thông qua cùng bộ nạp, lược đồ (schema) và các định nghĩa đích thực thi mà quá trình chạy lệnh sử dụng. Mọi thay đổi đều giữ nguyên chú thích và các thiết lập không liên quan trong tệp dự án.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Đọc cấu hình {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` đọc cấu hình đã được phân giải. `--path` chọn một nhánh con lồng nhau. `list` cũng hỗ trợ `--json`. `get` chọn một giá trị theo ký pháp dấu chấm. `view --defaults` phân biệt các giá trị mặc định được kế thừa trong chế độ hiển thị cho người đọc.

## Chỉnh sửa giá trị {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Giá trị mặc định là chuỗi, trừ khi `--json` phân tích cú pháp thành giá trị JSON. `set` và `unset` hỗ trợ `--dry-run` để hiển thị thay đổi dự kiến mà vẫn giữ nguyên tệp. Thao tác chỉnh sửa sẽ thay đổi tài liệu dự án và giữ nguyên cấu hình kế thừa tại nguồn gốc của nó.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Chỉnh sửa tương tác {#interactive-editing}

Chạy `xec config` trong terminal để duyệt qua các đích thực thi, biến, tác vụ, giá trị mặc định và thiết lập tùy chỉnh. Trình chỉnh sửa tương tác sử dụng các prompt của Kit. Thao tác hủy sẽ kết thúc lần chỉnh sửa hiện tại trước khi thay đổi được ghi nhận.

Các lệnh tương tác yêu cầu cả đầu vào và đầu ra từ terminal. Môi trường CI, đầu vào được chuyển hướng, `--quiet` và các chế độ xuất dữ liệu máy đều yêu cầu truyền tham số tường minh đối với những thao tác có hỗ trợ.

## Đích thực thi {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` sẽ hỏi thông tin về máy chủ SSH, container Docker hoặc pod Kubernetes cùng các thiết lập kết nối của nó. `edit` mở định nghĩa được chỉ định. Định danh đầy đủ sẽ chọn chính xác mục tương ứng, chẳng hạn `hosts.staging` hoặc `containers.worker`. Tên ngắn không tiền tố được chấp nhận khi nó xác định duy nhất một định nghĩa.

`delete` yêu cầu xác nhận trước khi xóa. `--force` xác nhận tường minh việc xóa định nghĩa được chỉ định cho mục đích tự động hóa. `add`, `edit` và `delete` đều hỗ trợ `--dry-run`.

## Biến {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Truyền giá trị cho `vars set` sẽ ghi trực tiếp giá trị đó, kể cả chuỗi rỗng. Bỏ qua giá trị sẽ mở prompt nhập liệu. Tên biến sử dụng chữ cái in hoa, chữ số và dấu gạch dưới, bắt đầu bằng chữ cái hoặc dấu gạch dưới.

`import` đọc các phép gán từ tệp `.env` được chỉ định. `export` ghi các biến hiện tại ra tệp được chỉ định. Các tham chiếu `$secret:` đang lưu trữ sẽ được xuất ra dưới dạng chú thích hướng dẫn người đọc dùng `xec secrets get`.

`vars delete` yêu cầu xác nhận trong terminal trừ khi có `--force`. `set`, `delete` và `import` hỗ trợ `--dry-run`.

## Tác vụ {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` hiển thị tác vụ được chỉ định. `create` mở trình chỉnh sửa định nghĩa tương tác. `validate` kiểm tra các dạng tác vụ được bộ thực thi hỗ trợ. `delete` xác nhận đúng tác vụ được chỉ định, dùng `--force` cho tự động hóa. `create` và `delete` hỗ trợ `--dry-run`.

## Giá trị mặc định {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Bốn trình chỉnh sửa này ghi các giá trị mặc định cho đích thực thi hoặc lệnh sau khi hoàn tất thành công toàn bộ luồng prompt. Mỗi trình chỉnh sửa đều hỗ trợ `--dry-run`. Các tệp thông thường có thể giữ nguyên các giá trị mặc định ở dạng ngầm định. Hãy dùng `config set` cho thay đổi tường minh không tương tác.

Mã nguồn hiện tại suy xuất trình chỉnh sửa mặc định cho lệnh từ các tùy chọn lệnh gốc (native) và lệnh con đã đăng ký. Nó không còn hiển thị các lược đồ không tồn tại như `exec`, `sync` hoặc các bí danh thuần túy như `cp`. Các khóa không xác định và các điều khiển chỉ dùng cho một lần gọi lệnh sẽ bị từ chối. Thay đổi này mới hơn bản phát hành 0.12.0.

## Kiểm tra hợp lệ và doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` nạp cấu hình và báo cáo các vấn đề về lược đồ, đích thực thi và định nghĩa tác vụ. Lỗi kiểm tra hợp lệ sẽ trả về mã thoát thất bại. `validate --output json` trả về một tài liệu gồm `valid`, `errors` và `warnings`. `doctor --output json` gộp cả các thay đổi lẫn kết quả kiểm tra hợp lệ vào trong cùng một tài liệu.

`doctor` chuẩn hóa phiên bản cấu hình và đề xuất bổ sung siêu dữ liệu dự án còn thiếu. Trong mã nguồn hiện tại, lệnh này kiểm tra hợp lệ toàn bộ ứng viên đề xuất trước khi ghi bất kỳ bản sửa lỗi nào; các tùy chọn lệnh gốc không hợp lệ cũng sẽ chặn việc ghi tệp. `--dry-run` kiểm tra hợp lệ và xem trước ứng viên đó mà không lưu lại. `--defaults` bổ sung phần nền tảng dùng chung (`version: '1.0'` và đích thực thi cục bộ), chứ không tạo thêm một danh mục trùng lặp cho mọi giá trị mặc định của CLI hay adapter.

Các hiệu chỉnh về kiểm tra hợp lệ và giá trị mặc định này mới hơn bản npm 0.12.0. Trên phiên bản phát hành đó, hãy rà soát các chỉnh sửa được đề xuất và chạy kiểm tra hợp lệ tường minh sau khi chỉnh sửa. Siêu dữ liệu là không bắt buộc, và một đích Kubernetes hoàn toàn hợp lệ khi chọn pod theo nhãn (label) mà không cần chỉ định tên pod tường minh.

## Độ tin cậy cấu hình {#configuration-trust}

Cấu hình có chứa phần thay thế lệnh (command substitution) có thể thực thi mã trong quá trình nạp. Sự chấp thuận được gắn với nội dung tệp đã được rà soát.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` tìm tệp `.xec/config.yaml` hoặc `.xec/config.yml` gần nhất mà không nạp các lệnh bên trong, sau đó yêu cầu chấp thuận. `--list` hiển thị các chấp thuận hiện có. `--revoke` thu hồi chấp thuận đối với cấu hình dự án được chọn.

## Hướng dẫn liên quan {#related-guides}

- [Tệp cấu hình](../../configuration/config-file.md)
- [Kiểm tra hợp lệ cấu hình](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
