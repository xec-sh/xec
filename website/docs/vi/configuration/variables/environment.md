---
title: "Biến môi trường"
description: "Đầu vào cấu hình, môi trường tiến trình con và secret mà không có quyền thực thi ngầm định"
slug: "/vi/docs/configuration/variables/environment"
locale: "vi"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Biến môi trường {#environment-variables}

Sử dụng biến môi trường cho các giá trị được cung cấp bởi máy trạm, CI runner hoặc trình quản lý dịch vụ. Giữ phần định nghĩa thao tác, lựa chọn target và xác thực trong cấu hình dự án đã được rà soát. Một giá trị không phải là quyền cho phép thực thi lệnh.

Có ba môi trường tách biệt: tiến trình đang chạy Xec, cấu hình được Xec phân giải, và tiến trình con hoặc target từ xa. Việc thiết lập một biến cấu hình không tự động xuất biến đó sang tiến trình con hay máy chủ từ xa.

:::note Phạm vi phiên bản
Cách xử lý nguyên văn đối với đầu vào lúc chạy (runtime), nội suy tác vụ an toàn, bản xem trước không chạy lệnh và `envMode: 'replace'` mô tả phần triển khai của bản 0.13.0.
Không mặc định các đảm bảo này tồn tại trong phiên bản phát hành Xec 0.12.0. Hãy giữ các giá trị chưa tin cậy bên ngoài cấu hình thực thi trên bản phát hành đó; nâng cấp trước khi dựa vào các ranh giới này. Các ví dụ chỉ đọc giá trị môi trường thông thường không cần chế độ thay thế (`replace`).
:::

## Các loại biến môi trường {#environment-variable-types}

### Thiết lập Xec {#1-xec-system-variables}

| Biến | Mục đích |
| --- | --- |
| `XEC_CONFIG` | Tệp cấu hình bổ sung, được gộp đè lên cấu hình dự án |
| `XEC_PROFILE` | Profile được chọn khi phía gọi chưa chỉ định rõ profile nào |
| `XEC_HOME_DIR` | Thư mục cấu hình toàn cục; mặc định là `~/.xec` |
| `XEC_COMMANDS_PATH` | Các thư mục lệnh dự án bổ sung |
| `XEC_DEBUG` | Bật đầu ra chẩn đoán; hủy thiết lập trong vận hành bình thường |
| `NO_COLOR` | Yêu cầu đầu ra terminal không có màu |

Trong nhánh phát triển, đường dẫn lệnh sử dụng dấu phân tách danh sách đường dẫn theo nền tảng: `:` trên POSIX, `;` trên Windows. Xec 0.12.0 tách thiết lập này theo `:`, nên không phù hợp với đường dẫn có ký tự ổ đĩa trên Windows. Thư mục lệnh chứa mã thực thi; chỉ thêm các thư mục đáng tin cậy. `XEC_NO_INTERACTIVE` được dùng bởi tính năng tạo khung (scaffolding); nó **không** phải là đảm bảo phổ quát rằng mọi lệnh sẽ tránh nhắc nhập tương tác. Hãy dùng các tùy chọn phi tương tác tường minh của từng lệnh và hành vi CI đã được tài liệu hóa.

### Biến cấu hình {#2-configuration-variables}

Sử dụng `XEC_VARS_` cho dữ liệu cấu hình. Mỗi dấu gạch dưới trở thành dấu phân tách đường dẫn, và các giá trị vẫn giữ kiểu chuỗi:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Thao tác này ghi đè `vars.database.host`, chứ không phải `vars.database_host`. Đối với khóa chứa dấu gạch dưới, hãy khai báo khóa trong YAML và tham chiếu tới một biến môi trường thông thường bằng `${env.NAME}`. Không dùng các tên `XEC_` tùy ý cho thiết lập ứng dụng. Trình nạp sẽ ánh xạ các tên có tiền tố tới đường dẫn cấu hình; các đường dẫn không được hỗ trợ có thể gây lỗi xác thực. Nhánh phát triển từ chối mọi nỗ lực định nghĩa `tasks` hoặc `profiles` thông qua ghi đè môi trường.

### Secret {#3-secret-variables}

Theo mặc định, provider secret `env` đọc tiền tố `SECRET_`. Ví dụ, `${secrets.api-key}` sẽ đọc `SECRET_API_KEY`: tên khóa được chuyển thành chữ hoa và dấu chấm/gạch ngang trở thành dấu gạch dưới. Cung cấp giá trị thông qua môi trường của tiến trình Xec, không qua tệp đã commit hay đối số dòng lệnh. Xem [quản lý secret](#secret-management).

### Biến ứng dụng {#4-user-environment-variables}

Các tên như `APP_API_URL`, `NODE_ENV` và `PATH` thuộc về ứng dụng hoặc máy chủ. Xec đọc chúng thông qua `${env.NAME}` trong cấu hình hoặc `process.env.NAME` trong script cục bộ. Hãy dùng tiền tố riêng của ứng dụng thay vì tiền tố dành riêng `XEC_`. Giữ nguyên các biến máy chủ như `HOME` và `PATH` trừ khi thao tác thực sự cần một giá trị khác.

## Sử dụng biến môi trường {#using-environment-variables}

### Giá trị cấu hình {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Một giá trị chưa được thiết lập mà không có giá trị mặc định sẽ gây lỗi. Chuỗi rỗng là một giá trị đã được cung cấp; nó không kích hoạt giá trị mặc định. Bộ nội suy của nhánh phát triển chấp nhận cả `${env.NAME:default}` và `${env.NAME:-default}` với cùng ngữ nghĩa **chỉ khi chưa thiết lập**; đây không phải là toán tử `:-` (rỗng hoặc chưa thiết lập) của shell.

Giá trị môi trường, tham số tác vụ, kết quả secret và đầu ra lệnh vẫn giữ nguyên dạng chuỗi ký tự trong nhánh phát triển, ngay cả khi văn bản chứa `${cmd:...}`. Các template cấu hình đã được rà soát có thể tham chiếu tới biến khác; dữ liệu lúc chạy không thể trở thành văn bản template có thể thực thi một cách đệ quy. Điều này không biến tệp cấu hình thành một sandbox: các biểu thức `${cmd:...}` do tác giả viết là mã thực thi và đòi hỏi [độ tin cậy cấu hình](../../commands/built-in/config.md).

### Tác vụ lệnh {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Chạy `pnpm exec xec run show-mode`. Trường `env` của tác vụ cung cấp giá trị cho tiến trình con; nó không thay thế môi trường cục bộ được kế thừa. Đối với tác vụ nhiều bước, giá trị ở cấp bước sẽ ghi đè giá trị ở cấp tác vụ, và các tùy chọn thực thi tường minh ghi đè cả hai. Giá trị mặc định của target được áp dụng trước giá trị của tác vụ/thực thi. Một target từ xa chỉ nhận các giá trị đã khai báo cho nó; đừng mặc định toàn bộ môi trường cục bộ của bạn sẽ được chuyển tiếp.

Với các đối số lệnh nội suy, hãy để Xec tự xử lý việc thoát ký tự (escaping). Trong nhánh phát triển, `${params.name}` được coi là dữ liệu, kể cả bên trong các từ được bọc ngoặc kép thông thường của POSIX/PowerShell. Tham chiếu đặt sau ký tự thoát shell, trong chú thích hoặc các chương trình shell lồng nhau mơ hồ sẽ bị từ chối; mảng đối số không thể xuất hiện bên trong dấu ngoặc kép. Ưu tiên nội suy không bọc ngoặc kép và argv tường minh khi có thể. Không xây dựng chuỗi lệnh shell từ các chuỗi chưa được tin cậy.

### Script {#in-scripts}

Trường `script` của tác vụ là một đường dẫn tệp, không phải phần thân JavaScript nội tuyến. Script dưới đây kiểm tra sự tồn tại mà không in ra thông tin xác thực:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Chạy `pnpm exec xec run ./verify-environment.ts`. Script thực thi cục bộ trong tiến trình Xec. Giá trị môi trường mặc định của tác vụ/target áp dụng cho engine lệnh `$target` của chúng; chúng không viết lại `process.env`, không chuyển script sang máy từ xa hay cô lập các câu lệnh import của nó. Hãy dùng tác vụ lệnh (command task) nếu muốn chạy tiến trình con sở hữu tách biệt.

## Thứ tự ưu tiên biến môi trường {#environment-variable-precedence}

Các nguồn cấu hình được gộp theo thứ tự từ mức ưu tiên thấp nhất đến cao nhất:

1. Giá trị mặc định tích hợp sẵn.
2. Cấu hình toàn cục trong `XEC_HOME_DIR` (thông thường là `~/.xec`).
3. Cấu hình dự án.
4. Tệp được chọn bởi `XEC_CONFIG`.
5. Các phần ghi đè môi trường có tiền tố như `XEC_VARS_PORT`.
6. Các phần ghi đè biến và target của profile đang kích hoạt.

Do đó, giá trị của profile có thể ghi đè `XEC_VARS_PORT`. Đây là thứ tự ưu tiên cấu hình, tách biệt với việc gộp môi trường tiến trình con. Đối với giá trị không phải bí mật, hãy kiểm tra kết quả bằng `pnpm exec xec config get vars.port`; không xuất toàn bộ cấu hình đã phân giải chứa thông tin xác thực vào nhật ký CI.

## Thiết lập biến môi trường {#setting-environment-variables}

### Lần gọi hoặc shell hiện tại {#shell-export}

Trên các shell POSIX, đặt tiền tố cho một lần gọi lệnh:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

Trong PowerShell, thiết lập môi trường tiến trình trước khi gọi cùng lệnh đó:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Các ví dụ này giả định tác vụ `show-mode` ở trên đã tồn tại. Chúng không tạo thiết lập máy chủ lâu dài hay triển khai ứng dụng.

### Tệp `.env` {#env-files}

Xec không tự động nạp các tệp `.env`, và `dotenv` không phải là provider secret đã được triển khai. Hãy dùng cơ chế chèn môi trường của CI/trình quản lý dịch vụ hoặc một trình nạp tệp môi trường tường minh, đáng tin cậy trước khi khởi chạy Xec. Lệnh `source` của shell thực thi tệp như mã lệnh; nó không phải là trình phân tích dotenv an toàn. Tránh dùng `export $(cat .env | xargs)` vì cách này làm mất dấu ngoặc kép và có thể làm lộ giá trị. Giữ các tệp `.env` thật bên ngoài hệ thống quản lý phiên bản; tệp `.env.example` chỉ nên chứa tên biến và các giá trị mặc định vô hại.

### Tác vụ CI {#cicd-systems}

Cung cấp secret bằng môi trường được bảo vệ của hệ thống CI, giới hạn phạm vi cho bước thực sự cần chúng. Cài đặt các dependency đã khóa của dự án trước khi chạy `pnpm exec xec run <task>`. Rà soát xem bản sửa đổi workflow nào và đóng góp chưa tin cậy nào có thể truy cập các giá trị đó. Xec không tự cấu hình quyền CI, không cấp phát secret hay tự động biến một lần triển khai lặp lại thành an toàn chỉ vì nó là một tác vụ.

### GitHub Actions {#github-actions}

Thiết lập các đầu vào không phải bí mật trong bảng ánh xạ `env` của job/step và đưa thông tin xác thực từ kho lưu trữ secret của repository hoặc environment. Giới hạn môi trường triển khai và quyền truy cập độc lập với Xec. Luôn cần có bước checkout, cài đặt dependency và một bước `run` tường minh; chỉ riêng khối `env` không tạo thành một workflow.

### GitLab CI {#gitlab-ci}

Sử dụng các biến CI được bảo vệ, giới hạn phạm vi cho môi trường và job dự định. Việc che (mask) nhật ký không ngăn được job đọc môi trường của nó; hãy rà soát mã của job và độ tin cậy của runner trước khi cung cấp thông tin xác thực.

### Jenkins {#jenkins}

Gắn kết thông tin xác thực bên trong stage pipeline phù hợp. Gọi cùng lệnh dự án Xec đã ghim phiên bản tại đó; không đưa giá trị thông tin xác thực vào chuỗi lệnh shell hoặc lưu bền vững chúng trong cấu hình dự án được tạo ra.

## Chọn profile qua môi trường {#profile-selection-via-environment}

### Mặc định phiên làm việc {#default-profile}

`XEC_PROFILE` chọn một profile đã khai báo cho các lệnh có nạp cấu hình dự án. Nó không ảnh hưởng đến một script độc lập chỉ bằng việc được thiết lập. Hãy dùng môi trường tường minh hoặc job CI đã được rà soát thay vì suy đoán profile production từ tên người dùng, tên nhánh hay sự hiện diện của biến `CI`.

### Một lần gọi lệnh {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Ví dụ này giả định profile `staging` đã tồn tại. Profile được truyền tường minh bởi phía gọi API có độ ưu tiên cao hơn `XEC_PROFILE`. Xem [profiles](../profiles/overview.md) để biết cách khai báo và kế thừa.

### Lựa chọn tường minh trong tự động hóa {#dynamic-profile-selection}

Một job CI có thể chọn profile đã được rà soát từ đầu vào môi trường được khai báo của nó. Hãy xác thực lựa chọn đó trước khi gọi Xec và từ chối các giá trị không xác định; không dùng production làm phương án dự phòng cho nhánh hoặc người dùng không nhận diện được.

## Quản lý secret {#secret-management}

### Provider môi trường {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Cung cấp `SECRET_API_KEY` trước khi nạp cấu hình này. Giá trị rỗng từ provider được coi là thiếu; không dùng secret rỗng làm giá trị đánh dấu (sentinel). Các provider đã triển khai là `local`, `env` và `git`; Vault, AWS Secrets Manager, 1Password và dotenv chưa được triển khai. Việc tra cứu secret cũng có cơ chế dự phòng môi trường `SECRET_`; tiền tố provider tùy chỉnh không phải là một ranh giới cô lập.

Thao tác ghi của provider vào `env` chỉ thay đổi tiến trình hiện tại. Chúng không tồn tại qua nhiều lần gọi hoặc cập nhật kho secret của CI. Không đặt secret vào `vars` trừ khi có thành phần tiêu thụ cần giá trị đã phân giải đó, và không bao giờ in ra toàn bộ kết quả.

## Gỡ lỗi biến môi trường {#debugging-environment-variables}

### Truy vết đầu vào không bí mật {#trace-variable-resolution}

Theo dõi đầu vào được đặt tên qua môi trường máy chủ, tham chiếu cấu hình và phép gán `env` của tiến trình con. Kiểm tra sự hiện diện ở từng ranh giới thay vì in toàn bộ giá trị môi trường hoặc cấu hình. Danh sách [thứ tự ưu tiên](#environment-variable-precedence) giải thích profile nào được khai báo có thể ghi đè giá trị đó.

### Kiểm thử ghi đè {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Dùng một giá trị vô hại và profile dự kiến của dự án. Thao tác này xác minh việc phân giải, chứ không kiểm tra xem ứng dụng có chấp nhận cổng đó hay tiến trình từ xa có nhận được giá trị hay không.

## Các mẫu phổ biến {#common-patterns}

### Phát triển {#development-environment}

Giữ các địa chỉ API cục bộ và chế độ chạy trong profile phát triển hoặc các giá trị mặc định không bí mật. Yêu cầu thông tin xác thực một cách tường minh. Tránh đặt `DEBUG=*` chung chung trong các ví dụ có thể bị sao chép vào môi trường dùng chung.

### Production {#production-environment}

Để trình quản lý dịch vụ hoặc môi trường CI được bảo vệ cung cấp secret lúc chạy. Chọn target triển khai và profile một cách tường minh. Không lưu cấu hình đã phân giải chứa thông tin xác thực thành một artifact phát hành có thể tái sử dụng.

### Docker {#docker-environment}

Khai báo môi trường container thông qua target Docker hoặc cấu hình triển khai sở hữu nó. Không gắn cứng secret vào các chỉ thị `ENV` của Dockerfile hay các lớp image. `process.env` cục bộ không phải là môi trường của container.

### Kubernetes {#kubernetes-environment}

Sử dụng các tham chiếu biến môi trường/Secret đã rà soát của workload và cơ chế kiểm soát truy cập của Kubernetes. Việc truyền giá trị cho lệnh `kubectl exec` không cập nhật Deployment hay xoay vòng các pod của nó. Xec không tự động thực hiện các hiệu ứng vòng đời đó một cách ngầm định.

## Thực hành bảo mật tốt nhất {#security-best-practices}

### Giữ thông tin xác thực ngoài mã nguồn {#1-never-commit-secrets}

Giữ thông tin xác thực, tệp môi trường thật và cấu hình đã phân giải ngoài Git. Việc ignore một tệp sau khi đã commit không xóa lịch sử của nó; hãy xoay vòng các thông tin xác thực đã lộ thông qua chủ sở hữu của chúng. Dùng [các provider secret](#secret-management) để cung cấp dữ liệu mà không nhúng vào chuỗi lệnh.

### Chọn chủ sở hữu secret {#2-use-secret-management}

Dùng provider sở hữu thông tin xác thực đó, với quyền truy cập giới hạn cho thao tác. Biến môi trường chỉ là phương tiện vận chuyển giá trị, không phải lưu trữ mã hóa hay dịch vụ quản lý secret bền vững.

### Xác thực trước khi tạo hiệu ứng {#3-validate-required-variables}

Kiểm tra các tên bắt buộc, định dạng giá trị và target đã chọn trước khi bắt đầu thay đổi trạng thái. Một phụ thuộc tác vụ (task dependency) hoặc bước kiểm tra bằng script tường minh có thể đảm nhận việc xác thực này; không có hợp đồng `hooks.before` cho tác vụ. Chạy thử (dry-run) là bản xem trước, không phải giấy phép bỏ qua xác thực hay bằng chứng cho thấy việc triển khai sẽ thành công.

### Giới hạn đầu ra {#4-sanitize-output}

Chỉ báo cáo tên các biến bị thiếu, không báo cáo giá trị của chúng. Cơ chế che thông tin trong chẩn đoán chỉ là lớp bảo vệ dự phòng, không đảm bảo mọi secret đặc thù của ứng dụng đều được nhận diện. `stdout`/`stderr` thô của API cố ý khả dụng cho phía gọi; hãy làm sạch những gì bạn xuất ra nhật ký hoặc báo cáo.

### Giới hạn đầu vào tiến trình con {#5-use-minimal-exposure}

Bảng ánh xạ `env` thông thường sẽ **gộp** với các biến cục bộ được kế thừa. Nó không phải là danh sách cho phép (allowlist). Core trong nhánh phát triển hỗ trợ `envMode: 'replace'` tường minh ở cục bộ, cũng được chuyển tiếp bởi Pipeline và các thao tác phát hành. Chế độ đó chỉ truyền bảng ánh xạ được cung cấp, bao gồm cả `PATH` tường minh khi cần; bỏ trống bảng ánh xạ đồng nghĩa với một môi trường trống. Các adapter từ xa sẽ từ chối chế độ thay thế trước khi thực thi. Xem [môi trường Pipeline](../../ops/pipeline.md) và [đầu vào phát hành](../../ops/release.md).

Chế độ thay thế giới hạn đầu vào tiến trình; nó không sandbox hệ thống tệp, mạng hay quyền truy cập kernel. Trường `env` của tác vụ YAML không bật chế độ này. Hãy chọn API thực thi phù hợp và danh tính tiến trình/container có quyền tối thiểu cho thao tác.

## Xử lý sự cố {#troubleshooting}

### Giá trị bị thiếu {#variable-not-found}

Kiểm tra sự tồn tại mà không làm lộ giá trị:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Nếu việc nạp cấu hình thất bại, hãy kiểm tra xem biến đã được export vào tiến trình Xec chưa và chữ hoa/thường có khớp không. Một giá trị nằm trong tệp shell cha hoặc dịch vụ từ xa không tự động khả dụng ở cục bộ. Chỉ kiểm tra các khóa cấu hình không bí mật đã biết.

### Thứ tự ưu tiên ngoài mong muốn {#variable-not-overriding}

Kiểm tra profile đang kích hoạt và thứ tự nguồn cấu hình ở trên. `XEC_VARS_APP_NAME` nghĩa là `vars.app.name`, không phải `vars.app_name`. Các giá trị ghi đè từ môi trường là chuỗi; hãy xác thực/ép kiểu đầu vào số hoặc boolean của ứng dụng tại ranh giới sở hữu của chúng. Hủy thiết lập `XEC_DEBUG` sau khi chẩn đoán xong, và rà soát mọi nhật ký gỡ lỗi trước khi chia sẻ.

### Ký tự đặc biệt {#special-characters}

Đặt dấu ngoặc phù hợp theo shell máy chủ trước khi Xec khởi chạy. Ví dụ, dấu ngoặc đơn trong POSIX giữ nguyên văn `$`, dấu backtick và khoảng trắng:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Nội suy của Xec và phân tích cú pháp của shell là hai giai đoạn khác nhau. Tránh để dữ liệu lúc chạy bị shell phân tích cú pháp lần thứ hai; hãy dùng tham số template hoặc argv tường minh thông qua Core.

## Ghi chú theo từng nền tảng {#platform-specific-notes}

### Linux và macOS {#linuxmacos}

Các lệnh `export` ảnh hưởng đến shell hiện tại và các tiến trình con cháu của nó. Trình quản lý dịch vụ có thể dùng một môi trường khác với shell tương tác. Đừng mặc định việc chỉnh sửa tệp khởi động shell sẽ cập nhật dịch vụ đang chạy.

### Windows {#windows}

`$env:NAME` của PowerShell và `set NAME=value` của CMD ảnh hưởng đến cây tiến trình hiện tại. Các thiết lập người dùng/máy bền vững ảnh hưởng đến các tiến trình trong tương lai, không ảnh hưởng đến thực thể Xec đang chạy. Dùng `;` cho danh sách thư mục lệnh với CLI nhánh phát triển.

### WSL {#wsl}

Các tiến trình Windows và WSL có quy ước môi trường và đường dẫn riêng biệt. Chỉ chuyển tiếp các giá trị được đặt tên mà bạn cần; không chia sẻ toàn bộ môi trường chứa secret hoặc trộn lẫn đường dẫn lệnh Windows với Linux.

## Cấu hình dễ bảo trì {#best-practices}

### Tài liệu hóa các tên bắt buộc {#1-document-required-variables}

Với mỗi đầu vào, hãy ghi tài liệu về chủ sở hữu, định dạng kỳ vọng, có bắt buộc hay không và có được phép xuất hiện trong nhật ký không. Một danh sách trong README là tài liệu, không phải bước xác thực thực thi được; tác vụ hoặc ứng dụng phải tự thực hiện việc kiểm tra.

### Cung cấp ví dụ vô hại {#2-provide-example-configuration}

Tệp `.env.example` có thể liệt kê các giá trị mặc định cục bộ không bí mật và phần giữ chỗ rỗng cho các thông tin xác thực bắt buộc. Giải thích cách runtime được chọn nạp tệp đó; Xec không tự động nạp tệp chỉ vì nó mang tên đó.

### Giữ không gian tên rõ ràng {#4-use-consistent-naming}

Dành riêng `XEC_` cho các thiết lập và ghi đè của Xec. Sử dụng tiền tố ứng dụng ổn định cho các giá trị thông thường và tiền tố provider secret đã cấu hình cho thông tin xác thực.

### Nhóm cấu hình có chủ đích {#5-group-related-variables}

Sử dụng đối tượng `vars` lồng nhau cho các thiết lập liên quan và xác thực chúng cùng nhau. Nhớ rằng `XEC_VARS_DATABASE_HOST` trỏ tới một đường dẫn lồng nhau; dấu gạch dưới là dấu phân tách, không phải ký tự nguyên văn trong cú pháp ghi đè đó.

## Xem thêm {#see-also}

- [Biến](./overview.md): tham chiếu và nội suy.
- [Profile](../profiles/overview.md): cấu hình theo môi trường đã được rà soát.
- [Các lệnh cấu hình](../../commands/built-in/config.md): kiểm tra và độ tin cậy.
- [Tác vụ](../tasks/overview.md): các thao tác thực thi được và phụ thuộc.
