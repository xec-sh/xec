---
title: "Xác thực cấu hình"
description: "Kiểm tra cấu hình, hiểu kết quả trả về và bổ sung các bước kiểm tra tiền điều kiện tường minh mà không thực thi triển khai."
slug: "/vi/docs/configuration/advanced/validation"
locale: "vi"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Xác thực cấu hình {#configuration-validation}

Hãy kiểm tra cấu hình trước khi chạy một thao tác. Tách biệt ba câu hỏi:
tài liệu có thể nạp được không, cấu hình bên trong có được hỗ trợ không, và
target dự kiến có thể thực hiện thao tác đó không? Một kết quả kiểm tra cấu hình
thành công chỉ trả lời cho đúng những bước kiểm tra mà nó thực sự đã chạy; nó
không phải là biên nhận xác nhận triển khai.

:::warning Giới hạn của Xec 0.13.0
CLI có thể báo cấu hình mặc định là hợp lệ sau khi một tệp YAML sai cú pháp bị
trình nạp không nghiêm ngặt (non-strict loader) bỏ qua. Đừng chỉ dùng riêng
`xec config validate` làm bước kiểm tra chặn lỗi (fail-closed) cho một tệp chưa
được tin cậy hoặc vừa chỉnh sửa. Bước kiểm tra thư viện ở chế độ nghiêm ngặt
tường minh dưới đây sẽ từ chối các lỗi nạp tệp. Giới hạn này vẫn còn trong bản
0.13.0. Bản phát hành tiếp theo sẽ từ chối các tệp cấu hình sai cú pháp hoặc không
đọc được ở mọi chế độ nạp, đồng thời từ chối trường hợp thiếu tệp được chỉ định
tường minh. Các đường dẫn tự động dò tìm tùy chọn vẫn có thể vắng mặt. Cho đến
khi bản phát hành đó được cài đặt, hãy sử dụng bước kiểm tra nghiêm ngặt bên dưới.
:::

## Những gì được kiểm tra {#validation-levels}

| Tầng | Nội dung kiểm tra | Điều không khẳng định được |
| --- | --- | --- |
| Nạp tệp | Phân tích cú pháp YAML, chọn nguồn, phân giải profile và nội suy giá trị | Rằng mọi tệp kỳ vọng đều đã được nạp bởi một trình gọi không nghiêm ngặt |
| Cấu hình | Cú pháp phiên bản, các trường của target, định nghĩa task, kế thừa profile, các secret provider được hỗ trợ và giá trị mặc định của lệnh CLI | Khả năng kết nối từ xa hoặc trạng thái sẵn sàng của ứng dụng |
| Tiền kiểm thao tác (Preflight) | Các kiểm tra được cài đặt tường minh bởi task hoặc ứng dụng của bạn | Tự động rollback, thực thi đúng một lần hoặc quyền thay đổi trạng thái của target |

Quá trình xác thực có thể nạp cấu hình. Một biểu thức `${cmd:...}` được khai
báo là mã thực thi, và các secret provider có thể đọc trạng thái bên ngoài.
Hãy dùng `evaluateCommands: false` cho bước kiểm tra bằng thư viện nếu bắt buộc
phải từ chối các lượt đánh giá đó. Việc từ chối có nghĩa là giá trị đó không thể
được xác lập theo chính sách hiện hành.

### Xác thực lược đồ (Schema) {#1-schema-validation}
Trình xác thực kiểm tra các trường cấu hình được hỗ trợ. Nó không cam kết kiểm
tra toàn bộ JSON Schema đối với mọi giá trị tùy ý bên dưới `vars`.

### Xác thực ngữ nghĩa {#2-semantic-validation}
Việc phân tích task, kế thừa profile và lược đồ mặc định của lệnh cung cấp các
kiểm tra khác nhau. Việc thiếu giá trị lúc chạy hoặc phân giải target vẫn có thể
gây lỗi về sau khi thực thi.

### Xác thực lúc chạy (Runtime) {#3-runtime-validation}
Hãy chạy các phép thăm dò tường minh, có giới hạn đối với target dự kiến. Bản
thân việc xác thực cấu hình không thực thi bài kiểm tra mức độ sẵn sàng từ xa.

## Cấu trúc cấu hình {#configuration-schema}

### Cấu trúc {#schema-structure}
Một cấu hình gồm có `version` và các phần tùy chọn `vars`, `targets`, `tasks`,
`profiles`, `scripts`, `commands` và `secrets`. Xem
[tài liệu tham khảo cấu hình](../config-file.md) để biết từng hợp đồng được hỗ trợ.

### Kiểu dữ liệu {#type-validation}
Giữ nguyên kiểu số và boolean trong YAML. Các giá trị ghi đè từ biến môi trường
luôn là chuỗi; hãy xác thực các phép chuyển đổi đặc thù của ứng dụng thay vì
mặc định rằng hệ thống sẽ tự ép kiểu.

## Kiểm tra một cấu hình {#validation-commands}

### Xác thực cơ bản {#basic-validation}

Chạy các lệnh sau trong dự án có cấu hình đã được rà soát:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` chọn tệp và `--profile` chọn môi trường. `tasks validate` kiểm tra
định nghĩa của các task chứ không chạy chúng. `config validate` không có các
tùy chọn `--runtime`, `--strict`, `--targets`, `--errors-only` hay `--report`.
Hãy dùng `xec config --help` và phần trợ giúp của lệnh con để xem lược đồ lệnh
đã cài đặt.

### Xác thực chi tiết {#detailed-validation}
Kết quả JSON tách riêng lỗi (errors) và cảnh báo (warnings). Đây là cùng một
luồng xác thực như đầu ra dạng dễ đọc cho người, với cùng những giới hạn đó.

Kiểm tra riêng các giá trị đã phân giải:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

Cấu hình đã phân giải có thể chứa các giá trị nhạy cảm. Tránh thu thập toàn bộ
cấu hình vào log CI dùng chung; chỉ chọn những trường cần thiết cho việc chẩn đoán.

### Xác thực có chọn lọc {#selective-validation}
`config tasks validate` kiểm tra các định nghĩa task. Với mục khác, hãy chọn nó
bằng `config list --path` và bổ sung kiểm tra định kiểu của ứng dụng sở hữu;
không có cờ xác thực chung kiểu `--targets` hay `--variables`.

## Từ chối lỗi nạp tệp một cách tường minh {#custom-validation}

### Script xác thực {#validation-scripts}

Cài đặt `@xec-sh/ops` làm dependency được ghim phiên bản của dự án. Lưu nội dung
sau thành `.xec/check-config.ts` và chạy `pnpm exec xec run .xec/check-config.ts`:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Tệp được chọn bị thiếu hoặc sai cú pháp sẽ bị từ chối. Chế độ nạp nghiêm ngặt
từ chối cả cảnh báo xác thực lẫn lỗi. Bước kiểm tra từ Ops này không thay thế
cho việc CLI xác thực các tùy chọn lệnh tích hợp; hãy dùng cả hai khi cấu hình
có khai báo `commands`. Nếu việc xác thực cần đến secret hoặc provider thực thi,
hãy quyết định phạm vi được phép một cách tường minh thay vì thay thế bằng một
giá trị rỗng.

### Xác thực trước khi thực thi {#pre-execution-validation}

Một script task bằng YAML chỉ tham chiếu tới tệp đó; nó không chứa JavaScript nội tuyến:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Quy tắc ở tầng ứng dụng {#validation-rules}

Hãy dùng một bước đầu tiên tường minh cho tiền kiểm (preflight). Các trường
`hooks`, `dependsOn`, `schedule` của task và các quy tắc `validation` tùy ý
không được triển khai. Với đồ thị phụ thuộc, hãy dùng [Pipeline API](../../ops/pipeline.md);
với các quy tắc đặc thù của ứng dụng, hãy viết một hàm định kiểu được task gọi tới.

## Chẩn đoán cấu hình bị từ chối {#common-validation-errors}

| Chẩn đoán | Kiểm tra |
| --- | --- |
| Lỗi nạp YAML | Cú pháp và đúng tệp được chọn bởi `--config` hoặc `configFilePath` |
| Thiếu hoặc sai `version` | Trường `version` cấu hình chẳng hạn `"1.0"`; giá trị này tách biệt với phiên bản gói Xec |
| Cổng SSH không hợp lệ | Một số trong khoảng từ 1 đến 65535 |
| Thiếu tham chiếu container hoặc pod | Các trường target `container`/`image` hoặc `pod`/`selector` |
| Task không hợp lệ | Đúng một trong các trường `command`, `script` hoặc `steps`, cộng thêm các trường task được hỗ trợ |
| Lỗi kế thừa profile | Profile cơ sở được nêu tên có tồn tại và chuỗi kế thừa không có vòng lặp |
| Secret provider không được hỗ trợ | Một provider đã được triển khai: `local`, `env` hoặc `git` |
| Giá trị mặc định của lệnh không hợp lệ | Tên và kiểu của tùy chọn trong lược đồ CLI thực tế của lệnh đó |

### Thiếu trường bắt buộc {#missing-required-fields}
Xác thực cấu hình hiệu lực và xác nhận đúng nguồn mong muốn đã được nạp.
Các giá trị mặc định có thể tự điền vào; sự hiện diện của chúng không chứng minh
rằng tệp đã khai báo chúng.

### Tham chiếu không hợp lệ {#invalid-references}
Kiểm tra định danh của target hoặc task lồng nhau đối chiếu với cấu hình dự kiến.
Chỉ riêng cấu trúc hợp lệ không chứng minh được rằng tài nguyên từ xa có tồn tại.

### Phụ thuộc vòng tròn {#circular-dependencies}
Loại bỏ các vòng lặp trong kế thừa profile và các lệnh gọi task lồng nhau. Đối
với đồ thị phụ thuộc DAG, hãy dùng Pipeline API thay vì các trường `dependsOn`
không được hỗ trợ trong bước của task.

### Sai lệch kiểu dữ liệu {#type-mismatches}
Dùng đúng kiểu tham số task đã khai báo và chuyển đổi dữ liệu đầu vào bên ngoài
một cách tường minh. Một chuỗi như `"8080"` không tự động là giá trị cổng ở cấp
ứng dụng.

Biến chỉ là dữ liệu, không phải khai báo lược đồ: việc định nghĩa `vars.port`
không thiết lập giá trị tối thiểu, tối đa hay quy tắc nghiệp vụ. Hãy khai báo
kiểu tham số task khi phù hợp và kiểm tra các ràng buộc miền giá trị trong mã.
Với các giá trị chưa xác định, chỉ dùng giá trị mặc định có chủ đích khi nó mang
ý nghĩa vận hành hợp lệ.

## Biến {#variable-validation}

### Biến chưa được định nghĩa {#undefined-variables}
Cung cấp các giá trị bắt buộc một cách tường minh. Một giá trị mặc định nên đại
diện cho lựa chọn hợp lệ, chứ không che giấu việc thiếu thông tin xác thực,
target hay định danh bản phát hành.

### Phân giải biến {#variable-resolution}
Dùng `config get vars.NAME` cho một giá trị được chọn. Tham số của task được
phân giải trong ngữ cảnh gọi lệnh; việc kiểm tra phần định nghĩa không cung cấp
đầu vào lúc chạy của nó.

### Tham chiếu vòng tròn {#circular-references}
Giữ cho các tham chiếu biến tự định nghĩa không tạo thành vòng lặp. Bước kiểm
tra tự tham chiếu trực tiếp của trình xác thực không phải là bằng chứng cho thấy
mọi đồ thị nội suy khả dĩ đều sẽ phân giải được.

## Target {#target-validation}

### Kiểm tra kết nối {#connectivity-testing}
Chọn một phép thăm dò chỉ đọc và thời gian chờ một cách tường minh. Một phép
thăm dò thành công chỉ chứng minh khả năng và target quan sát được tại thời
điểm đó.

### SSH {#ssh-target-validation}
Lược đồ kiểm tra host và cổng. Việc xác thực, độ tin cậy host-key và quyền thực
thi lệnh được thiết lập bởi thao tác SSH, không phải bởi bước xác thực YAML.

### Docker {#docker-target-validation}
Khai báo một container hoặc image cùng danh sách volume/port đúng kiểu. Adapter
Docker sở hữu danh mục tài nguyên, lỗi daemon và trạng thái sẵn sàng; việc xác
thực không kéo image về.

### Kubernetes {#kubernetes-target-validation}
Khai báo pod hoặc selector và namespace/context dự kiến. Thao tác Kubernetes
thiết lập quyền truy cập cluster, lựa chọn tài nguyên và phân quyền.

## Task {#task-validation}

### Hình thức thực thi {#task-structure}
Mỗi task chọn một hình thức: một lệnh, một đường dẫn script hoặc một danh sách
các bước. Các trường thực thi không được hỗ trợ sẽ bị từ chối thay vì được coi
là tính năng hợp lệ.

### Phụ thuộc giữa các bước {#step-dependencies}
Dùng các bước theo thứ tự hoặc chế độ song song có giới hạn của task. Một bước
YAML không có hợp đồng DAG `dependsOn`; Pipeline API tách biệt mới cung cấp
khả năng này.

### Tham số {#parameter-validation}
Khai báo `required`, `type` và các ràng buộc áp dụng được như `values` dạng
enum hoặc `min`/`max` dạng số. Kiểm tra các quy tắc nghiệp vụ liên trường trong
hàm sở hữu.

## Profile {#profile-validation}

### Kế thừa {#inheritance-chain}
Giữ cho profile cơ sở được định nghĩa rõ và chuỗi `extends` không có vòng lặp.
Xác thực đúng profile mà người vận hành thực sự chọn, bao gồm các tệp profile
tách riêng.

### Hợp nhất {#profile-merging}
Dùng `config --profile staging view` để kiểm tra góc nhìn hiệu lực được chọn.
Các profile ghi đè cấu hình dự án và cấu hình suy ra từ môi trường trong trình
nạp này; xem [thứ tự ưu tiên nguồn](../../ops/config.md#config-sources-priority-order).

## Kiểm tra môi trường dự kiến {#environment-validation}

### Kiểm tra môi trường {#environment-checks}

Xác thực cấu hình không kết nối tới máy chủ SSH, không kéo image Docker, không
truy vấn Kubernetes hay kiểm tra tình trạng ứng dụng. Hãy bổ sung các bước kiểm
tra chỉ đọc sử dụng đúng target tường minh sẽ thực hiện thao tác. Ví dụ, sau khi
đã rà soát và ghi nhận SSH host key:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Script độc lập này giải phóng engine mặc định của nó trong `finally`. Trong một
ứng dụng dùng chung, bên sở hữu engine đó sẽ kiểm soát việc giải phóng. Chỉ thăm
dò những khả năng mà thao tác cần tới. Một máy chủ có thể kết nối tới không đồng
nghĩa với việc còn đủ dung lượng đĩa, đủ quyền hạn hay dịch vụ đang khỏe mạnh;
hãy xác lập những điều đó qua API của ứng dụng sở hữu. Một phép thăm dò thất bại
tuyệt đối không được tự chuyển sang thực thi cục bộ.

### Kiểm tra tài nguyên {#resource-validation}
Đo đạc dung lượng đĩa, bộ nhớ hoặc năng lực dịch vụ yêu cầu thông qua API thông
thường của target. Không lấy năng lực của máy cục bộ làm bằng chứng cho một
target từ xa.

## Tự động hóa và báo cáo {#continuous-validation}

### Phản hồi trước khi commit {#pre-commit-hooks}
Bước kiểm tra pre-commit có thể rút ngắn vòng phản hồi sau khi chỉnh sửa. Hãy
giữ phạm vi của nó chỉ trên các đầu vào đã thay đổi; việc nó thành công không
cấp quyền cho một lần triển khai về sau.

### Tích hợp CI {#cicd-integration}

Chạy bước kiểm tra nghiêm ngặt tường minh và các kiểm tra dự án bị ảnh hưởng
trước khi thực hiện thay đổi trạng thái. Ghim CLI và thư viện trong lockfile,
cài đặt các dependency ở chế độ đóng băng (frozen), và chỉ tái sử dụng kết quả
thành công cho đúng các đầu vào mà nó đã kiểm tra. Bước kiểm tra pre-commit là
phản hồi hữu ích; luồng triển khai vẫn nắm quyền quyết định cho phép chạy.

### Chấp nhận thao tác {#automated-testing}
Kiểm tra cả các luồng thất bại lẫn thành công: thiếu tệp, YAML sai cú pháp,
trường task không được hỗ trợ, từ chối tin cậy và target không khả dụng. Sử
dụng các fixture dùng một lần; bài kiểm tra cấu hình không được tạo tác dụng phụ
là triển khai lên production.

### Kết quả CLI có cấu trúc {#validation-reports}

#### Lưu báo cáo {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Các trường kết quả {#report-format}

Kết quả có cấu trúc như sau:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

CLI đặt mã thoát khác 0 khi có lỗi được báo cáo. Cảnh báo tách biệt với lỗi.
Hãy bảo toàn mã thoát và thông tin chẩn đoán; đừng bao giờ suy ra thành công chỉ
từ việc tệp đầu ra có tồn tại. Giới hạn trình nạp của bản 0.13.0 nêu trên cũng
áp dụng cho kết quả JSON này. Không có báo cáo HTML tích hợp sẵn hay kiểm tra
kết nối ngầm định.

## Chính sách xác thực {#best-practices}

### Xác thực ngay tại ranh giới đầu vào {#1-validate-early-and-often}
Từ chối các đầu vào không hợp lệ trước khi bắt đầu tạo hiệu ứng, sau đó truyền
các giá trị đã xác thực vào thao tác thay vì phân tích lại dữ liệu khác về sau.

### Sử dụng trình nạp nghiêm ngặt tường minh {#2-use-strict-mode}
Với bản 0.13.0, hãy dùng kiểm tra thư viện ở trên khi việc bỏ qua tệp bắt buộc
phải là một lỗi nghiêm trọng. Không có tùy chọn tương đương
`config validate --strict` trên CLI.

### Giữ cho các kiểm tra có thể tái lập {#3-automate-validation}
Ghim bộ công cụ (toolchain) và các dependency. Gắn các kết quả chấp nhận có
thể tái sử dụng với định danh thực tế của cấu hình và artifact, không chỉ với
một dấu thời gian.

### Giải thích từng quy tắc {#4-document-validation-rules}
Mô tả lỗi và hành động khắc phục ngay bên cạnh task hoặc API sở hữu. Không
khai báo dữ liệu `vars.validation` tùy ý như một chính sách thực thi.

### Tách biệt kiểm tra tĩnh và kiểm tra trực tiếp {#5-progressive-validation}
Chạy các kiểm tra tĩnh trong giai đoạn chuẩn bị. Kiểm tra trạng thái target đang
thay đổi sát thời điểm chạy thao tác phụ thuộc vào nó, mà không lặp lại các bản
dựng hay bài kiểm tra không đổi.

## Khắc phục sự cố {#troubleshooting}

### Định vị lỗi {#validation-failures}

Trước tiên hãy xác nhận phiên bản đã cài đặt, tệp được chọn và profile đang
kích hoạt. Thu hẹp lỗi về đúng tầng sở hữu: nạp YAML, xác thực cấu hình, phân
giải target, rồi mới đến thực thi thao tác. Chế độ xem trước không chạy thao tác
và không thể chứng minh kết quả lúc chạy của nó. Giữ các bí mật tách khỏi tệp
đính kèm chẩn đoán.

### Sửa đúng đầu vào sở hữu {#common-solutions}
Sửa tài liệu, target hoặc tham số đã chọn. Không thử chạy lại một thao tác thay
đổi trạng thái để kiểm tra xem lỗi cấu hình đã biến mất chưa, và cũng không tắt
lặng lẽ các cảnh báo khi nạp tệp.

## Áp dụng kết quả {#next-steps}
Chỉ tiếp tục khi các đầu vào bắt buộc và quan sát về target đã được xác lập.
Giữ một quyết định khôi phục tường minh cho các kết quả thao tác chưa xác định;
việc xác thực thành công không thể biến một lần triển khai chưa được xác nhận
thành một thất bại đã biết.

## Xem thêm {#see-also}

- [Nguồn và trường cấu hình](../config-file.md)
- [Các lệnh cấu hình CLI](../../commands/built-in/config.md)
- [Task và các giới hạn thực thi](../tasks/overview.md)
- [Giá trị môi trường](../variables/environment.md)
- [Khắc phục sự cố cấu hình](./troubleshooting.md)
