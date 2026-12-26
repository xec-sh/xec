---
sidebar_position: 1
title: "Tác vụ tự động hóa Xec đầu tiên của bạn"
description: "Biến một quy tắc giá danh mục thành một bước kiểm tra lặp lại được cho lập trình viên và CI."
slug: "/vi/docs/guides/automation/first-automation"
locale: "vi"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Tác vụ tự động hóa Xec đầu tiên của bạn {#your-first-xec-automation}

Một cửa hàng nhập giá sản phẩm theo đơn vị xu (cent). Giá trị `12.50` sẽ có nghĩa là mười hai xu rưỡi, vì vậy đội ngũ cần phát hiện lỗi này trước khi xuất bản danh mục. Hãy cung cấp cho lập trình viên và CI một lệnh duy nhất, `xec run check`, để báo lỗi khi gặp dữ liệu sai.

## Điều kiện tiên quyết {#prerequisites}

Bắt đầu trong một dự án đã có Node.js 22.18 trở lên, pnpm và [CLI được cài đặt cục bộ](../../introduction/installation.md#project-installation). Chạy các ví dụ từ thư mục chứa `package.json`. Xác nhận rằng `pnpm exec xec --version` in ra đúng phiên bản bạn đã ghim.

Tạo hai thư mục: `test` và `.xec`. Ba tệp bên dưới tạo nên trọn bộ kiểm tra. Node chạy các câu lệnh kiểm chứng (assertion) và Xec cung cấp cho đội ngũ một tác vụ được đặt tên rõ ràng. Không cần quy trình build hay dịch vụ nào phải khởi chạy trước.

## Viết bài kiểm tra danh mục {#your-first-script}

### 1. Tạo một danh mục nhỏ {#1-create-a-simple-script}

Lưu danh sách này thành `catalog.json`. Một mặt hàng miễn phí là hợp lệ.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Khiến dữ liệu không hợp lệ làm bài kiểm tra thất bại {#2-add-error-handling}

Tạo `test/catalog.test.mjs`. Đặt quy tắc tính giá vào trong bài kiểm tra để nó có thể giải thích chính xác sản phẩm nào bị lỗi.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Quyết định nơi đặt phần tương tác {#3-make-it-interactive}

Cùng một tệp phải đạt hoặc thất bại giống hệt nhau trong terminal và trên CI. Hãy giữ bài kiểm tra chạy không cần tương tác. Nếu người biên tập cần trợ giúp chọn danh mục, hãy đặt lựa chọn đó trong một [Kit prompt](../../kit/index.md) riêng trước khi bắt đầu kiểm tra.

## Sử dụng tệp cấu hình {#using-configuration-files}

### Tạo `.xec/config.yaml` {#create-xecconfigyaml}

Đặt tên và thời hạn cho bước kiểm tra. Xec sẽ chạy trực tiếp bài kiểm tra đó.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Chạy tác vụ đã cấu hình {#use-configuration-in-scripts}

Chạy `pnpm exec xec inspect tasks` và tìm `check`. Xem trước tác vụ, sau đó thực thi nó.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

Lệnh đầu tiên hiển thị kế hoạch. Lệnh thứ hai chạy bài kiểm tra và thoát thành công với danh mục mẫu. Hãy đổi `priceCents` của chiếc cốc (mug) từ `1250` sang `12.50` rồi chạy lại lệnh thứ hai. Kết quả sẽ thoát với mã khác 0. Chạy `node --test test/catalog.test.mjs` để xem trực tiếp câu lệnh kiểm chứng bị lỗi. Khôi phục lại `1250` và lặp lại bước kiểm tra.

## Tự động hóa đa môi trường {#multi-environment-automation}

### Thực thi cục bộ và từ xa {#local-and-remote-execution}

Đối với CI, hãy checkout đúng bản sửa đổi (revision) đó và chạy `pnpm install --frozen-lockfile`. Sử dụng `pnpm exec xec run check` trong bước xác minh của [hướng dẫn GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow). Hướng dẫn đó dùng `ci` cho một bộ kiểm tra lớn hơn, vì vậy hãy thay thế bằng tên tác vụ của dự án này.

Nếu danh mục nằm trên một máy chủ khác, hãy xác định bản sao nào cần được kiểm tra hợp lệ. Hàm `readFile` cục bộ luôn đọc bản sao cục bộ ngay cả khi script cũng chạy các [lệnh SSH](../../targets/ssh/overview.md).

### Tự động hóa trong container Docker {#docker-container-automation}

Đối với bài kiểm tra trong container, hãy cung cấp sẵn Node, bài kiểm tra và danh mục theo cùng cấu trúc thư mục làm việc. Chạy bước kiểm tra bên trong môi trường đó. Chỉ truyền mỗi tên container sẽ không tự động sao chép tệp hay cài đặt công cụ.

## Thực thi song song {#parallel-execution}

Một bài kiểm tra danh mục độc lập thứ hai có thể nằm trong cùng bộ kiểm tra. Chỉ tiến hành xuất bản sau khi mọi bước kiểm tra bắt buộc đều thành công. Đối với các lệnh tách biệt có điều kiện tiên quyết khác nhau, hãy dùng [pipeline](../../ops/pipeline.md).

## Thực hành tốt nhất {#best-practices}

### 1. Bảo toàn lỗi {#1-always-handle-errors}

Một câu lệnh kiểm chứng không được bắt vốn đã làm trình chạy báo lỗi. Chỉ bắt lỗi khi cần bổ sung ngữ cảnh hữu ích, sau đó truyền tiếp lỗi ra ngoài.

### 2. Giới hạn biến môi trường {#2-use-environment-variables-safely}

Bài kiểm tra chỉ đọc dữ liệu mẫu công khai. Nó không cần token registry hay token triển khai.

### 3. Cung cấp phản hồi tiến độ {#3-provide-progress-feedback}

Đặt tên mỗi bài kiểm tra theo đúng quy tắc mà nó thực thi. Đưa định danh sản phẩm vào thông báo lỗi để người biên tập có thể sửa đúng dòng bị sai.

### 4. Đảm bảo chạy lại an toàn {#4-make-scripts-idempotent}

Bước kiểm tra giữ nguyên dữ liệu đầu vào không đổi. Hãy chạy thử hai lần trên cùng một tệp trước khi đưa vào CI.

## Các mẫu phổ biến {#common-patterns}

### Dọn dẹp khi thoát {#cleanup-on-exit}

Nếu một bài kiểm tra sau này tạo bản sao tạm thời, hãy đăng ký thao tác dọn dẹp với trình chạy kiểm tra ngay khi bản sao được tạo. Chỉ xóa bản sao do chính bài kiểm tra đó sở hữu.

### Thực thi có điều kiện {#conditional-execution}

Quyết định xem việc thiếu tệp danh mục có phải là lỗi hay không. Ở đây tệp này là bắt buộc, nên thao tác đọc thất bại sẽ dừng bước kiểm tra.

### Tạo mẫu với biến {#template-with-variables}

Giữ nguyên tên tệp cố định cho đến khi có danh mục thứ hai. Khi bạn thêm một [tham số tác vụ](../../commands/built-in/run.md#task-parameters), hãy kiểm tra hợp lệ danh mục được chọn dựa trên một tập giá trị cho phép.

## Xử lý sự cố {#troubleshooting}

### Không tìm thấy lệnh {#command-not-found}

Kiểm tra `node --version` và `pnpm exec xec --version`. Dùng `pnpm exec xec inspect tasks` để xác nhận Xec đã tìm thấy `check`.

### Từ chối quyền truy cập {#permission-denied}

Trình chạy cần quyền đọc đối với cả hai tệp. Kiểm tra quyền sở hữu tệp và thư mục làm việc trước khi thay đổi quyền.

### Gỡ lỗi script {#debugging-scripts}

Chạy trực tiếp bài kiểm tra Node từ thư mục gốc dự án. Nếu chạy trực tiếp thành công, hãy so sánh bản xem trước của tác vụ với lệnh bạn vừa chạy.

## Tóm tắt {#summary}

Bài kiểm tra sở hữu một quy tắc nghiệp vụ. Tác vụ gán cho nó một tên gọi ổn định và thời hạn thực thi. CI chạy cùng bước kiểm tra đó trên đúng bản sửa đổi mà nó dự định phát hành.

## Bước tiếp theo {#next-steps}

- [Thêm lệnh dự án định kiểu sử dụng bước kiểm tra Ops có sẵn](./workflow-design.md)
- [Chạy nhiều bước kiểm tra theo thứ tự](./ci-cd-pipelines.md#simple-build-pipeline)
- [Chuyển đổi từ npm script hiện có](../../migration/from-npm-scripts.md)
- [Xác minh bản phát hành gói](../../ops/release.md)
