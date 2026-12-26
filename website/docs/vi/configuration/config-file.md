---
title: "Cấu trúc tệp cấu hình"
description: "Các trường cấu hình, thứ tự ưu tiên nguồn và ranh giới thực thi được triển khai"
slug: "/vi/docs/configuration/config-file"
locale: "vi"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Cấu trúc tệp cấu hình {#configuration-file-structure}

Tệp cấu hình dự án mô tả các giá trị dùng chung, đích thực thi và tác vụ. Phiên bản định dạng là `version: '1.0'`; giá trị này độc lập với phiên bản gói Xec đã cài đặt. `name` và `description` là siêu dữ liệu tùy chọn.

## Vị trí tệp {#file-location}

Từ thư mục làm việc, quá trình tìm kiếm ưu tiên thư mục cha gần nhất chứa `.xec/config.yaml` hoặc `.xec/config.yml`, tiếp theo là `package.json` gần nhất có trường `workspaces`, rồi đến thư mục gốc `.git` gần nhất. Nếu không tìm thấy, nó sẽ quay về thư mục làm việc hiện tại.

Trong thư mục gốc được chọn, `.xec/config.yaml` và `.xec/config.yml` được ưu tiên hơn `xec.yaml` và `xec.yml` ở cấp gốc. Nếu thư mục làm việc khác với thư mục gốc đó, các tệp ứng viên trong `.xec` của thư mục làm việc cũng được kiểm tra trước các tệp ở cấp gốc. Tệp dự án đầu tiên tìm thấy sẽ được sử dụng; các tệp ứng viên này không được hợp nhất với nhau.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Tùy chọn `--config` tường minh sẽ thay thế cơ chế tự tìm kiếm dự án đối với lệnh hỗ trợ tùy chọn đó. Ngược lại, `XEC_CONFIG` sẽ bổ sung một tệp có mức ưu tiên cao hơn vào cấu hình đã tìm thấy. Cả hai cách đều không loại bỏ các lớp cấu hình toàn cục, môi trường hay hồ sơ (profile).

## Cấu trúc gốc {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Định dạng tệp {#file-format}

Sử dụng YAML mã hóa UTF-8 và đặt dấu ngoặc kép cho các giá trị cần giữ nguyên kiểu chuỗi. Thụt lề hai dấu cách giúp các ánh xạ dễ đọc hơn. Tránh trùng lặp khóa ánh xạ: chúng không thể đại diện cho các lớp cấu hình tách biệt.

## Biến {#variables-section}

Biến là dữ liệu cấu hình có thể tái sử dụng: chuỗi, số, boolean, mảng và đối tượng lồng nhau.

### Nội suy biến {#variable-interpolation}

| Tham chiếu | Ý nghĩa |
| --- | --- |
| `${vars.app.name}` hoặc `${app.name}` | Một biến cấu hình |
| `${env.HOME}` | Một biến môi trường tiến trình |
| `${env.DEPLOY_ENV:staging}` | Biến môi trường kèm giá trị dự phòng dạng chuỗi nguyên văn |
| `${params.message}` | Một tham số tác vụ, được phân giải cho lần gọi đó |
| `${secrets.api_key}` hoặc `${secret:api_key}` | Một giá trị từ nhà cung cấp bí mật đã chọn |
| `${cmd:git rev-parse --short HEAD}` | Đầu ra chuẩn đã cắt khoảng trắng từ một lệnh shell chạy lúc tải cấu hình |

Dấu phân cách giá trị dự phòng là `:`, không phải `:-` của Bash. Tham chiếu không phân giải được sẽ gây lỗi; nó không bị âm thầm thay thế bằng giá trị rỗng. Không đặt tên biến cấu hình là `env`, `params`, `cmd` hoặc `secret`, vì đây là các không gian tên dành riêng.

### Thay thế bằng lệnh {#command-substitution}

Tham chiếu lệnh là cấu hình có khả năng thực thi. Hãy xem xét và phê duyệt chính xác tệp cấu hình trước khi tải bằng [cơ chế tin cậy cấu hình](../commands/built-in/config.md#configuration-trust). Lệnh bị lỗi sẽ làm quá trình tải cấu hình thất bại. Khi lưu qua `ConfigurationManager`, khuôn mẫu ban đầu sẽ được giữ nguyên thay vì ghi các giá trị bí mật hoặc đầu ra chuẩn đã phân giải xuống đĩa.

Mã nguồn hiện tại coi tham số, giá trị ghi đè từ môi trường, bí mật và đầu ra chuẩn của lệnh là dữ liệu đầu cuối; nó không đánh giá đệ quy chúng như các khuôn mẫu mới. Bản sửa lỗi bảo mật này mới hơn phiên bản 0.12.0 đã phát hành. Cho đến khi nâng cấp, không đưa các giá trị không đáng tin cậy vào định nghĩa lệnh shell có nội suy.

## Đích thực thi {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Đây chỉ là các khai báo; ví dụ này không tự tạo máy chủ, container hay pod. Hãy dùng tham chiếu đầy đủ như `hosts.staging` khi một đích khác có thể trùng tên ngắn. Đối với cấu hình SSH, tên trường là `user`; còn API lập trình của Core dùng `username`. Hãy kiểm tra khóa máy chủ đã xác minh trước khi kết nối.

Đặt thời hạn thực thi trong `targets.defaults.timeout` hoặc trong từng tác vụ cụ thể. Không có thiết lập thực thi `timeout` hay `XEC_TIMEOUT` ở cấp gốc. Các giá trị mặc định riêng cho bộ điều hợp nằm dưới `targets.defaults.ssh`, `.docker` hoặc `.kubernetes`; xem [tài liệu tham chiếu đích](./targets/overview.md) để biết các trường được hỗ trợ.

## Tác vụ {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Một tác vụ sử dụng một lệnh, một kịch bản, hoặc một danh sách các bước. Các bước có thể chạy lệnh, kịch bản hoặc một tác vụ có tên khác. Không được suy diễn khả năng không được hỗ trợ từ một khóa YAML tùy ý: lập lịch, bộ nhớ đệm tác vụ, hook sự kiện và khôi phục tự động không được trình thực thi tác vụ cấu hình triển khai. Mã nguồn hiện tại từ chối tường minh các khai báo trước đây từng được chấp nhận này.

Giá trị mặc định của tác vụ và bước, chạy song song (fan-out), hủy bỏ và chính sách xử lý lỗi được trình bày chi tiết trong [hướng dẫn tác vụ](./tasks/simple-tasks.md). Một kịch bản có thể triển khai quy trình phức tạp hơn thông qua Ops. Lệnh khôi phục không phải bằng chứng cho thấy quá trình khôi phục đã thành công; hãy xác minh điều kiện hậu nghiệm trước khi báo cáo thành công.

## Hồ sơ cấu hình {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Một hồ sơ (profile) ghi đè `vars` và `targets`. Chọn hồ sơ bằng `XEC_PROFILE=staging`, bằng tùy chọn `profile` của thư viện, hoặc bằng tùy chọn `--profile` đã khai báo của một lệnh CLI. Đây không phải cờ gốc dùng chung cho mọi lệnh; `xec run` sử dụng `XEC_PROFILE`. Tệp `.xec/profiles/staging.yaml` riêng lẻ chỉ chứa phần thân của hồ sơ, không bọc trong khóa `profiles:`. Các hồ sơ được kế thừa phải tồn tại; hãy giữ mối quan hệ kế thừa thật rõ ràng.

## Mặc định lệnh {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

Mã nguồn hiện tại xác thực các mục này dựa trên chính cây tùy chọn Commander dùng để phân tích cú pháp CLI. Hãy dùng tên lệnh chuẩn (`copy`, không phải `cp`), tên tùy chọn kiểu camelCase và tên lệnh con lồng nhau thực tế. Giá trị đã cấu hình ghi đè mặc định của trình phân tích; giá trị CLI truyền tường minh — bao gồm `false`, `0` và chuỗi rỗng — luôn thắng. Các khóa không xác định sẽ gây lỗi trước khi thao tác sở hữu bắt đầu.

Các lệnh sử dụng mục này gồm `on`, `in`, `copy`, `forward`, `watch`, `logs` và `docker`. Các điều khiển gọi lệnh như `config`, `profile`, `dryRun` và `output` phải được chọn trực tiếp trên dòng lệnh. Không có mục dùng chung `commands.defaults`. Các bản sửa lỗi về thứ tự ưu tiên và xác thực này chưa có trong bản npm 0.12.0; với phiên bản đó, hãy truyền các tùy chọn quan trọng một cách tường minh và kiểm tra hành vi thực tế.

## Kịch bản {#scripts-section}

Lược đồ hiện có chứa `scripts.env`, `scripts.globals` và `scripts.sandbox`, nhưng trình nạp kịch bản không triển khai các cơ chế kiểm soát đó. `profile.env` cũng đưa dữ liệu vào `scripts.env` và không phải cách đáng tin cậy để cấu hình tiến trình. Không sử dụng bất kỳ mục nào trong số đó làm ranh giới bảo mật.

Hãy thiết lập giá trị tiến trình một cách tường minh trong kịch bản hoặc trong ánh xạ `env` của tác vụ/đích. Nhập các mô-đun một cách tường minh. Để cô lập thực thi, hãy dùng container thực tế hoặc ranh giới thực thi khác và xác minh các giới hạn của nó.

## Bí mật {#secrets-section}

```yaml
secrets:
  provider: env
```

Các nhà cung cấp đã được triển khai là `local`, `env` và `git`. Nhà cung cấp môi trường mặc định đọc các biến `SECRET_*`. Nhà cung cấp cục bộ lưu trữ các bí mật đã mã hóa; cấu hình lưu trữ của nó qua [lệnh secrets](../commands/built-in/secrets.md). Các tên đã từng được khai báo như `vault`, `aws-secrets`, `1password` và `dotenv` chưa có phần triển khai và sẽ bị từ chối.

Cấu hình nhà cung cấp được chọn trước khi nội suy biến tổng quát diễn ra; đừng mặc định rằng biểu thức `${...}` bên trong phần thiết lập nhà cung cấp đã được phân giải sẵn. Hãy truyền cho nhà cung cấp cấu hình cụ thể mà API của nó yêu cầu.

## Phần mở rộng không được hỗ trợ {#extensions-section}

Phiên bản 0.12.0 đã phát hành từng chấp nhận mảng `extensions` nhưng không nạp bất cứ thứ gì từ đó. Mã nguồn hiện tại đã gỡ bỏ lược đồ đó và từ chối khóa này trước khi khởi tạo hoặc thay thế lệnh. Hãy đặt lệnh gốc trong `.xec/commands/`, nhập một gói thông thường từ kịch bản, hoặc khai báo trực tiếp các tác vụ. Không có tệp kê khai phần mở rộng hay vòng đời cài đặt phần mở rộng nào.

## Thứ tự ưu tiên cấu hình {#configuration-precedence}

| Thứ tự ưu tiên, từ thấp đến cao | Nguồn |
| --- | --- |
| 1 | Cấu hình nền tích hợp sẵn |
| 2 | Cấu hình toàn cục |
| 3 | Tệp dự án hoặc tệp `--config` tường minh |
| 4 | Tệp `XEC_CONFIG` bổ sung |
| 5 | Ghi đè theo đường dẫn `XEC_*` |
| 6 | Hồ sơ đang kích hoạt |

Ví dụ, `XEC_VARS_APP_NAME=web` ghi chuỗi `web` tại `vars.app.name`. Mọi dấu gạch dưới đều dùng để phân tách các thành phần đường dẫn; cơ chế này không thể biểu diễn dấu gạch dưới nguyên văn trong tên khóa. Tham số tác vụ là dữ liệu gọi lệnh riêng biệt. Mã nguồn hiện tại cũng từ chối các định nghĩa tác vụ/hồ sơ có thể thực thi được cung cấp qua đường dẫn biến môi trường thay vì các tệp cấu hình đã được xem xét.

## Xác thực lược đồ {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI kiểm tra cấu hình và lược đồ mặc định của lệnh gốc. Nó không chứng minh khả năng truy cập từ xa, tính đúng đắn của kịch bản hay tình trạng triển khai. `doctor` thực hiện chỉnh sửa tường minh: hãy xem xét các thay đổi được đề xuất trước khi áp dụng. Không có cam kết di trú tự động nào từ một định dạng cấu hình cũ giả định.

## Xem thêm {#see-also}

- [Tổng quan cấu hình](./overview.md)
- [CLI cấu hình](../commands/built-in/config.md)
- [Biến](./variables/overview.md)
- [Tác vụ](./tasks/simple-tasks.md)
- [Đích thực thi](./targets/overview.md)
