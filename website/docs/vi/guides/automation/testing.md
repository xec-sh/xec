---
sidebar_position: 4
title: "Tự động hóa kiểm thử"
description: "Chạy các bài kiểm thử trọng tâm qua tác vụ Xec và xác minh rằng điều kiện tiên quyết thất bại sẽ chặn các hành động tiếp theo."
slug: "/vi/docs/guides/automation/testing"
locale: "vi"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Tự động hóa kiểm thử {#test-automation}

Một lệnh kiểm thử hữu ích cho phép bạn tái hiện lỗi tại máy cục bộ và cho CI biết
khi nào cần dừng. Hãy kiểm thử chính phần tự động hóa đó nữa. Cụ thể, một bước kiểm tra
thất bại phải ngăn không cho hành động phụ thuộc vào nó được chạy.

## Tổng quan {#overview}

Chọn giao diện nhỏ nhất phù hợp với bộ kiểm thử.

| Nhu cầu | Bên đảm nhiệm |
| --- | --- |
| Assertion, fixture, snapshot và báo cáo kiểm thử | Trình chạy kiểm thử hiện có |
| Một lệnh đặt tên sẵn hoặc các bước kiểm tra có thứ tự | Một tác vụ trong `.xec/config.yaml` |
| Tùy chọn, kế hoạch đọc được bằng máy hoặc đồ thị phụ thuộc | Một lệnh dự án trong `.xec/commands/` sử dụng Ops |
| Phiên bản runtime, container dịch vụ và lưu trữ báo cáo | Nhà cung cấp CI |

## Tự động hóa kiểm thử đơn vị {#unit-testing-automation}

### Trình chạy kiểm thử cơ bản {#basic-test-runner}

[Ví dụ CI](./ci-cd-pipelines.md#simple-build-pipeline) định nghĩa
`ci:unit` và tác vụ bao bọc `ci`. Trong dự án đã cài đặt CLI
chính thức, hãy chạy bộ kiểm thử nhỏ nhất đang lỗi trước, sau đó chạy toàn bộ luồng.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Nếu một package đã định nghĩa lệnh kiểm thử đơn vị riêng, hãy trỏ tác vụ vào
lệnh đó. Giữ cấu hình trình chạy kiểm thử và việc chọn tệp ở một nơi duy nhất.

### Trình quản lý bộ kiểm thử {#test-suite-manager}

Đối với đồ thị phụ thuộc, hãy kiểm thử kết quả có thể quan sát được khi xảy ra lỗi. Với
`@xec-sh/ops` trong dependency phát triển của dự án, hãy lưu đoạn mã sau thành
`.xec/tests/gate.test.mjs`. Nó khởi chạy một tiến trình Node thực tế thoát với
mã 7 và kiểm tra xem hàm phụ thuộc có không bao giờ chạy hay không.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Thêm tác vụ vào mục `tasks` hiện có trong `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

Bài kiểm thử đạt khi pipeline bên trong thất bại đúng như kỳ vọng. Hãy xóa
`dependsOn` trong một bản sao dùng thử và xác nhận bài kiểm thử phát hiện ra sai sót đó.
Khôi phục lại trước khi thêm `- task: test:automation` vào các bước `ci`.
Đối với kiểm tra sản xuất, hãy truyền kết quả pipeline thất bại về cho bên gọi.
[Pipeline API](../../ops/pipeline.md) cũng mô tả về việc hủy bỏ và các observer.

## Kiểm thử tích hợp {#integration-testing}

### Kiểm thử API {#api-testing}

Khởi động một thực thể dùng một lần trên một cổng riêng biệt. Chờ đúng danh tính dịch vụ
và trạng thái sẵn sàng kèm theo hạn chót (deadline). Gửi một yêu cầu công khai, xác minh
phản hồi và kiểm tra mọi tác động đã lưu thông qua một yêu cầu thứ hai. Việc một cổng
chấp nhận kết nối mới chỉ chứng minh rằng có tiến trình đang lắng nghe.

### Kiểm thử cơ sở dữ liệu {#database-testing}

Cấp cho mỗi worker một cơ sở dữ liệu hoặc schema thuộc quyền sở hữu của nó. Chạy các migration thực tế và
thực hiện một transaction qua đúng driver mà ứng dụng sử dụng.
Đối với thao tác ghi được thử lại, hãy khẳng định số dòng và giá trị cuối cùng. Ghi nhận trường hợp thiếu
cơ sở dữ liệu là một yêu cầu chưa được đáp ứng nếu job cam kết có kiểm thử tích hợp.

## Kiểm thử đầu cuối (End-to-End) {#end-to-end-testing}

### Kiểm thử trình duyệt với Playwright {#browser-testing-with-playwright}

Build một lần, kiểm tra các route được tạo và phục vụ chính đầu ra đó cho
trình duyệt. Kiểm thử URL trực tiếp, tải lại trang, điều hướng phía client và tiêu điểm bàn phím.
Bổ sung bước kiểm tra trước khi hydrate nếu sản phẩm cam kết nội dung được render từ server.

Tác vụ `docs:build` của kho mã nguồn Xec chạy Lumen và bước kiểm tra route.
Quy trình website của nó sau đó chạy các ví dụ CLI trong tài liệu và bộ kiểm thử
trình duyệt. Job trình duyệt cấp phát Chromium một cách tường minh. Hãy lưu trace khi gặp
lỗi và xóa thông tin xác thực cũng như dữ liệu cá nhân trước khi chia sẻ nó.

### Kiểm thử trên di động {#mobile-testing}

Kiểm thử ở khung nhìn nhỏ với thao tác chạm và điều hướng bàn phím. Bao gồm việc
mở menu, chuyển route và quay lại trang trước đó. Theo dõi độ phủ trên thiết bị
vật lý tách biệt với trình giả lập trình duyệt.

## Kiểm thử hiệu năng {#performance-testing}

### Kiểm thử tải {#load-testing}

Giữ cố định artifact, máy chạy, tập dữ liệu và tỷ lệ yêu cầu. Đo mức cơ sở (baseline),
làm nóng dịch vụ, rồi chạy cùng khối lượng công việc đó trên phiên bản ứng viên. Tách biệt
mẫu chạy nguội và chạy nóng. Báo cáo đồng thời số lượng mẫu, tỷ lệ lỗi, thông lượng và
các phân vị độ trễ.

### Kiểm thử chịu tải (Stress Testing) {#stress-testing}

Dùng môi trường cô lập và xác định điều kiện dừng trước khi tăng
mức đồng thời. Kiểm tra cách dịch vụ phục hồi khi lưu lượng trở lại bình thường.
Ghi nhận mức dùng tài nguyên và các yêu cầu chưa hoàn tất để thông lượng thấp không bị
hiểu nhầm thành cải thiện độ trễ.

## Kiểm thử bảo mật {#security-testing}

### Quét lỗ hổng {#vulnerability-scanning}

Chạy kiểm tra dependency của dự án trên đồ thị đã khóa. Gắn chặt báo cáo
kiểm tra với giá trị băm (digest) của lockfile tương ứng. Ghi nhận việc thiếu dữ liệu cảnh báo bảo mật là một
bước kiểm tra chưa hoàn chỉnh. Bài kiểm thử từ chối truy cập cần xác minh bản ghi được bảo vệ
vẫn giữ nguyên không đổi bên cạnh việc kiểm tra phản hồi.

## Quản lý dữ liệu kiểm thử {#test-data-management}

### Trình tạo dữ liệu kiểm thử {#test-data-generator}

Giữ dữ liệu tổng hợp trong các fixture của trình chạy kiểm thử. Ghi lại seed và định danh worker
kèm theo mỗi lỗi. Nếu bài kiểm thử cần tua thời gian, hãy truyền vào một đồng hồ (clock) hoặc dùng
công cụ điều khiển thời gian của trình chạy. Giữ đồng hồ thực cho các bài kiểm thử hạn chót và hủy bỏ.

## Kiểm thử liên tục {#continuous-testing}

### Kiểm thử ở chế độ theo dõi (Watch Mode) {#watch-mode-testing}

Tách riêng một tác vụ cục bộ cho lệnh watch của trình chạy kiểm thử. CI cần một
lần gọi hữu hạn có hạn chót. Một tiến trình watch đã in ra kết quả đạt
vẫn đang nắm giữ tài nguyên cho đến khi nó thoát hẳn.

### Phân tích tác động kiểm thử {#test-impact-analysis}

Dùng đồ thị phụ thuộc của công cụ workspace cho các package bị ảnh hưởng. Bao gồm cả
những package phụ thuộc vào giao diện công khai đã thay đổi. Một thay đổi ở lockfile, cấu hình
dùng chung hoặc tự động hóa có thể ảnh hưởng nhiều package, vì vậy hãy chạy bộ rộng hơn
khi tập ảnh hưởng chưa chắc chắn.

## Báo cáo kiểm thử {#test-reporting}

### Trình báo cáo kiểm thử toàn diện {#comprehensive-test-reporter}

Giữ báo cáo của trình chạy kiểm thử cho chi tiết assertion và dùng kết quả
pipeline để giải thích những giai đoạn nào đã chạy.

| Trường | Cách diễn giải |
| --- | --- |
| `status` | Trạng thái tổng thể: `success`, `failed` hoặc `cancelled`. |
| `steps[].skipped` | Kiểm tra điều kiện hoặc bước tiên quyết đã thất bại. Một bước bị bỏ qua không mang lại bằng chứng kiểm thử đạt. |
| `steps[].continued` | Một bước thất bại đã được phép tiếp tục. Hãy rà soát nó trước khi chấp nhận kết quả. |
| `steps[].outputTruncated` | Đầu ra giữ lại chỉ là một phần. Hãy lưu lại báo cáo đầy đủ của trình chạy kiểm thử. |

## Thực hành tốt nhất {#best-practices}

### 1. Cô lập kiểm thử {#1-test-isolation}

Tạo tài nguyên riêng cho mỗi lần chạy và đăng ký dọn dẹp ngay khi xác định được quyền sở hữu.
Đóng các client trước khi dừng dịch vụ của chúng. Đưa lỗi dọn dẹp lên hiển thị cùng
với lỗi kiểm thử ban đầu.

### 2. Quản lý kiểm thử không ổn định (Flaky Test) {#2-flaky-test-management}

Lưu lại lỗi đầu tiên, seed và chính xác các đầu vào của nó. Chỉ thử lại các bước kiểm tra
sẵn sàng chỉ đọc trong phạm vi hạn chót. Với thao tác ghi bị mất phản hồi,
hãy đối soát thao tác gốc trước khi gửi thêm một yêu cầu khác.

### 3. Song song hóa kiểm thử {#3-test-parallelization}

Phân bổ ngân sách worker qua các tầng. Hai job CI chạy ba bộ kiểm thử với bốn
worker mỗi bộ có thể dùng tới 24 worker. Đặt giới hạn tại nơi công việc được lập lịch và
đo lường kết nối cơ sở dữ liệu, bộ nhớ cũng như tranh chấp đĩa.

## Xử lý sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

| Triệu chứng | Chẩn đoán |
| --- | --- |
| Hành động phụ thuộc vẫn chạy sau khi thất bại | Kiểm tra tên trong `dependsOn` và mọi thiết lập `continueOnError`. |
| Tác vụ bị treo sau khi kiểm thử đạt | Kiểm tra chế độ watch, các socket đang mở và các hook dọn dẹp. |
| Hàm có giới hạn thời gian vẫn tiếp tục chạy | Truyền `ctx.signal` vào thao tác đang chờ và đợi quá trình dọn dẹp. Các bước dạng hàm đòi hỏi sự hợp tác chủ động. |
| Kiểm thử trình duyệt đạt trên bản build cũ | Kiểm tra thư mục đang được phục vụ và phiên bản từ bước build. |

## Các bước tiếp theo {#next-steps}

- [Kiểm thử lệnh dự án](../../commands/custom/command-testing.md)
- [Tích hợp GitHub Actions](../../recipes/integration/github-actions.md)
- [Diễn tập lỗi triển khai](./deployment.md#simple-file-based-deployment)

## Tóm tắt {#summary}

Một báo cáo kiểm thử hữu ích chỉ rõ assertion nào thất bại, phần việc nào đã bị
bỏ qua và những tài nguyên nào vẫn cần dọn dẹp. Hãy thực hành chạy luồng báo cáo đó
trước khi tin cậy dùng nó làm cổng kiểm duyệt triển khai.
