---
title: "Phát hành gói đã xác minh"
description: "Khai báo chính sách phát hành một lần. Chuẩn bị các gói lưu trữ đã niêm phong, xác nhận byte trên registry và đối chiếu GitHub từ cùng một thẻ Git."
slug: "/vi/docs/ops/release"
locale: "vi"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Phát hành gói đã xác minh {#verified-package-releases}

Một workspace có một lệnh phát hành duy nhất. Đầu vào của nó là phiên bản dự kiến, một commit sạch và một chính sách. Một bản phát hành hoàn tất có hai đầu ra được kiểm tra độc lập: danh mục gói đã xuất bản và một GitHub release công khai cho cùng thẻ (tag) đó. Một thẻ đã đẩy lên tự nó không chứng minh được điều nào trong hai điều này.

Với một dự án mới, hãy [đăng ký lệnh workspace](#use-the-library-in-another-workspace) trước. Chạy nó từ thư mục gốc của kho mã, cùng vị trí với tệp lockfile của dự án.

## Phát hành Xec {#release-xec}

Sử dụng trình điều khiển (driver) đã xuất bản được ghim phiên bản từ thư mục gốc workspace. CLI tự phát hiện `.xec/commands/release.ts`. Giữ đồ thị gói trong pnpm và quy trình build trong tác vụ hiện có của dự án. Git, npm, pnpm, tar và một GitHub CLI đã xác thực phải sẵn sàng. Bản thân Xec cũng build với Bun và Zig 0.15.2.

### Xuất bản lên registry Omnitron {#private-registry}

Một dự án thiết lập đích đến của mình trong công thức phát hành (recipe). Bộ điều hợp Omnitron sử dụng quyền đọc công khai và một trình xuất bản cục bộ cho các thao tác ghi đã được phê duyệt. Registry chấp nhận cả ba scope của dự án cho thao tác đọc mà không cần token. Hãy xem [hướng dẫn cài đặt](../introduction/installation.md#project-installation) dành cho bên tiêu thụ gói.

Đối với một bản phát hành được quản lý ổn định, truyền `--managed-registry` ở bước xuất bản. Một bộ điều khiển cục bộ chỉ cấp thông tin xác thực ngắn hạn cho một lần tải lên đã được phê duyệt. Giữ trình xuất bản tách biệt khỏi CI, kho mã nguồn và quá trình build gói.

### Hoàn tất bản phát hành trên GitHub và registry {#full-release}

Chọn một phiên bản chưa sử dụng và rà soát danh mục cũng như kế hoạch. Các lệnh này giả định dự án dùng registry Omnitron. Thay thế VERSION bằng phiên bản chính xác, không có chữ v đứng đầu.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

Bước chuẩn bị sẽ commit các cập nhật phiên bản và changelog. Nó cài đặt một bản chụp đóng băng (frozen snapshot) với các script cài đặt bị vô hiệu hóa, chạy bản build đã chọn và kiểm tra các gói lưu trữ trước khi gắn thẻ. Truyền `--offline` cho bước chuẩn bị nếu kho pnpm đã có đủ mọi dependency. Rà soát commit kết quả và các mã băm (digest) trước khi đẩy lên. Lệnh đẩy gửi nhánh và đúng thẻ đó một cách nguyên tử. Chờ quy trình push workflow đã cấu hình trên commit đó vượt qua.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Chạy thử (dry run) chỉ báo cáo bằng chứng cục bộ. Nó không thể dự đoán quyền từ xa, trạng thái CI hoặc trạng thái của một registry. Bước gửi phát hành (shipping) kiểm tra riêng các yếu tố đó, tải lên những gói còn thiếu, xác minh các gói lưu trữ và đối chiếu bản phát hành trên GitHub. Biên nhận cuối cùng ghi lại cả hai nguồn, phiên bản, commit, số lượng gói và URL.

Đối với Xec, GitHub Release ổn định mới nhất cũng yêu cầu một đợt triển khai Pages riêng. Kiểm tra job **verify** trong lượt chạy **Deploy Website** trên `main` để xác nhận trang web đã hoạt động. Để chạy lại hoặc cập nhật tài liệu, làm theo [hướng dẫn triển khai website](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Changelog và ghi chú phát hành {#changelog-and-release-notes}

Commit các thay đổi dưới tiêu đề `## Unreleased` đầu tiên trong từng tệp `CHANGELOG.md` áp dụng. Khi phiên bản thay đổi, bước chuẩn bị sẽ chuyển các mục đó sang một mục có ghi ngày tháng. Kiểm tra kết quả trong commit cập nhật phiên bản.

Ghi chú trên GitHub được tạo từ lịch sử Git và danh mục gói. Nếu không có mốc cơ sở, chúng bao gồm toàn bộ lịch sử đã commit. Để lấy phần chênh lệch cho bản phát hành, truyền `--notes-from` kèm ID commit đầy đủ của bản phát hành đã xuất bản trước đó khi gửi phát hành hoặc khôi phục. Giữ nguyên mốc cơ sở đó cho các lần thử lại. Nội dung khác biệt trên một GitHub release đã tồn tại sẽ làm dừng thao tác.

## Trình điều khiển đã xuất bản và tái sử dụng producer {#published-driver}

Giữ trình điều khiển được ghim độc lập với các gói đang được build. Giữ lại `.release-artifacts/VERSION/COMMIT` và nhật ký (journal) của nó cho đến khi việc xác minh hoàn tất. Quá trình khôi phục tiêu thụ lại các gói lưu trữ ban đầu. Các dự án cần tái sử dụng bước tạo đầu ra (producer) tốn kém qua nhiều lần nghiệm thu có thể dùng tùy chọn cấp thấp `retainProducer` của `prepareReleaseArtifacts`. Tùy chọn này yêu cầu mã băm của mọi đầu vào bên ngoài và một hàm nghiệm thu riêng trên một bản chụp chỉ chứa mã nguồn.

## Lỗi và khôi phục {#failure-and-recovery}

| Bằng chứng | Hành động |
| --- | --- |
| Bước chuẩn bị thất bại trước khi niêm phong | Sửa nguyên nhân, kiểm tra commit phiên bản và lặp lại bước chuẩn bị. |
| Một ứng viên đã đẩy lên bị lỗi CI bắt buộc | Sửa nguyên nhân. Dùng một phiên bản mới cho mã nguồn đã thay đổi và giữ nguyên thẻ cũ không thay đổi. |
| Phản hồi tải lên hoặc GitHub bị mất | Lặp lại đúng lệnh gửi phát hành đó hoặc dùng `--resume` thay cho `--ship`. Giữ nguyên các cờ registry và phạm vi ghi chú. |
| Tất cả các gói trên registry đã tồn tại, nhưng thiếu GitHub | Dùng `--github-only --yes` với lô gói đã niêm phong ban đầu. Mọi artifact trên registry phải được xác minh trước khi có thể ghi lên GitHub. |

Chỉ dùng `--github-only` khi tất cả các lượt tải lên đã thành công. Thao tác này kiểm tra chính xác thẻ và toàn bộ byte trên registry trước khi đối chiếu GitHub. Nó bỏ qua bước kiểm tra push workflow và không bao giờ yêu cầu trình xuất bản registry. Bỏ `--managed-registry` ngay cả đối với registry Omnitron.

Để khôi phục từ lịch sử, chạy trình điều khiển đã cài đặt với `--workspace` trỏ tới bản checkout sạch có gắn thẻ đang chứa bằng chứng phát hành gốc.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Một bản xem trước thành công vẫn cần các gói lưu trữ đã niêm phong, đúng thẻ từ xa và kết quả đọc lại từ registry khi bạn xác nhận.

### Bản tải lên vẫn đang chờ registry xử lý {#an-upload-is-still-awaiting-the-registry}

Giữ lại nhật ký (journal). So sánh tính toàn vẹn và các byte đã tải về của registry với gói lưu trữ đã niêm phong. Lỗi hết thời gian mạng để lại kết quả không xác định. Hãy đối chiếu trước khi thử một thao tác ghi khác. Không bao giờ thay thế một phiên bản đã tồn tại bằng các byte khác.

Nếu một gói đã gửi vẫn bị thiếu sau khi hết thời gian chờ, `--resume` có thể dừng với `Upload outcome unknown`. Hãy chờ registry công bố gói lưu trữ đó rồi thử lại đúng lệnh đó. Việc thiếu gói tự nó không cho phép thực hiện một lần tải lên khác. Chỉ một thông báo từ chối cấp quyền khớp tương ứng (`E401`, `ENEEDAUTH`, `E403` hoặc `EOTP`) mới cho phép thử lại mới. Nếu nhật ký chứa các kết quả xung đột, hãy giữ lại nhật ký và các gói lưu trữ gốc để điều tra. Không bao giờ xóa các mục nhật ký để ép chạy lại.

### Tiếp tục khi GitHub từ chối khóa SSH {#resume-when-github-rejects-the-ssh-key}

Kiểm tra riêng `git ls-remote --tags origin` và `gh auth status`. Truyền tải Git và quyền truy cập GitHub API độc lập với nhau. Khôi phục danh tính đã được phê duyệt và lặp lại giai đoạn bị gián đoạn với các đầu vào ban đầu.

## Sử dụng thư viện trong workspace khác {#use-the-library-in-another-workspace}

Giả sử một pnpm workspace xuất bản `@example/catalog` lên npm. Đánh dấu thư mục gốc là `private` nếu nó chỉ quản lý workspace. Cấp cho mỗi gói công khai một phiên bản và một script `build`. Giữ các bằng chứng được sinh ra bên ngoài Git bằng cách thêm `node_modules/`, `.release-artifacts/`, `.xec/cache/` và `.xec/.tmp/` vào `.gitignore`. Giữ sẵn các gói lưu trữ đã chấp nhận và nhật ký để phục vụ việc thử lại.

[Cấu hình quyền đọc gói](../introduction/installation.md#project-installation) và ghim trình điều khiển ở thư mục gốc workspace.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Lưu nội dung sau thành `.xec/commands/release.ts`. Thay thế cùng lúc scope, gói bắt buộc và kho GitHub. Chọn một workflow chạy khi đẩy lên nhánh phát hành. Một workflow chỉ kích hoạt bởi thẻ hoặc pull request không thể đáp ứng kiểm tra này.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

Bản build mặc định chạy các workspace công khai theo thứ tự phụ thuộc. Chỉ cung cấp `build` để thay thế bản build đó. Để kiểm tra các tệp đóng gói thực tế trước khi niêm phong, hãy dùng một [trình xác minh gói lưu trữ có kiểu dữ liệu](../scripting/basics/typescript-setup.md#complete-typescript-example) làm `verifyArtifact`.

Đích phát hành mặc định là npm ngay cả khi pnpm cài đặt dependency từ một mirror. Đối với một scope Omnitron được phê duyệt, đặt `registry` thành `https://registry.omnitron.dev/` và làm theo các bước [phát hành được quản lý](#full-release). Việc xuất bản được quản lý yêu cầu phiên bản ổn định và chạy bên ngoài CI.

## Chạy công thức phát hành qua Xec {#run-the-recipe-through-xec}

Commit lệnh, các tệp manifest, lockfile và quy tắc bỏ qua. Chạy các kiểm tra cục bộ sau từ một bản checkout sạch. Thay `1.2.0` bằng phiên bản bạn đề xuất.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Kiểm tra danh mục, kho lưu trữ, registry và workflow. Danh sách hiển thị tất cả các workspace công khai. Kế hoạch cũng kiểm tra scope và các gói bắt buộc. Xác nhận riêng từng bước. Đối với đích npm trong ví dụ, sử dụng các lệnh này với trình xuất bản npm đã cấu hình và GitHub CLI đã xác thực.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Chọn API công khai {#public-release-api}

| Nhu cầu | API công khai |
| --- | --- |
| Đăng ký toàn bộ quy trình pnpm với phần trợ giúp và tùy chọn gốc | `workspaceRelease` từ `@xec-sh/cli/release` |
| Kiểm tra bằng chứng Git và gói cục bộ bằng lập trình | `planRelease(root, version)` từ `@xec-sh/ops/release`. Kiểm tra `blockers` trong kết quả trả về. |
| Chấp nhận một gói lưu trữ đặc thù của dự án | `PrepareReleaseOptions['verifyArtifact']` từ `@xec-sh/ops/release` |
| Tích hợp một producer hiện có dưới khóa phát hành riêng của nó | `shipRelease` từ `@xec-sh/ops/release` |

Đối với trường hợp cuối cùng, hãy cung cấp danh mục đã chấp nhận, đúng commit, kho mã nguồn, ghi chú và chính sách CI. Callback `publish` của bên gọi sẽ đối chiếu các lượt tải lên còn thiếu. Callback `verifyRegistry` riêng biệt phải kiểm tra toàn bộ lô và ném lỗi khi có bất kỳ sự không khớp nào. Việc tạo bản phát hành trên GitHub chỉ chạy sau khi xác minh đó thành công.

### Kiểm tra gói lưu trữ hoặc chấp nhận một lô {#accept-a-batch}

Các API này có mặt trong Xec 0.13.10. Hãy nâng cấp đồng thời trình điều khiển đã ghim và thư viện Ops trước khi sử dụng chúng.

Dùng `verifyArtifact` khi bước kiểm tra chỉ thuộc về một gói đơn lẻ. `manifest` và `files` của nó đến từ cùng một lượt xác thực đã kiểm tra các điểm vào (entry point) đã đóng gói. Ví dụ, `files.has('binding.gyp')` phát hiện một đầu vào cài đặt native ngầm định mà không cần khởi chạy thêm tiến trình tar nào khác. Các đường dẫn là tương đối với thư mục gốc của gói và loại trừ thư mục. Một bên tiêu thụ độc lập có thể gọi `inspectPackedPackage(root, file, pkg, run)` để lấy cùng cặp dữ liệu đó. Kiểm tra mã SHA-512 dự kiến bằng `verifyReleaseArtifact(artifact)` khi đọc một tệp đã niêm phong trước đó.

Dùng `verifyArtifacts({ workspace, artifacts, run, signal })` cho bước kiểm tra tích hợp cần nhiều gói từ cùng một lần build. Nó chạy một lần sau khi tất cả các trình xác minh đơn lẻ thành công. Chọn các gói lưu trữ theo tên gói từ danh sách bất biến, chạy bên tiêu thụ qua `run` và ném lỗi khi có bất kỳ thất bại nào. Xec kiểm tra lại danh mục và tính toàn vẹn của mọi gói lưu trữ trước khi lưu giữ. Một lần kiểm tra bị hủy hoặc thất bại sẽ ngăn việc niêm phong. Khi dùng `retainProducer`, hãy đặt phần nghiệm thu vào callback `verify` của nó. Callback đó nhận một bản chụp mã nguồn mới và không thể kết hợp với bất kỳ trình xác minh cấp workspace nào.

### Kiểm tra tiến độ cục bộ và bằng chứng CI {#release-evidence}

`publicationProgress(prepared, registry)` đọc nhật ký cục bộ cho một đích đến. Nó trả về số lượng cho `total`, `confirmed` và `unattempted`, tên cho `waiting` và `uncertain`, cùng tên gói và mã từ chối cho từng mục `rejected`. Hàm này không bao giờ tải lên hoặc liên hệ tới registry. Hãy dùng `verifyPublishedRelease` để đọc lại độc lập từ registry.

Khi một workflow có thể thành công dù có các job bị bỏ qua, hãy cung cấp chính xác tên hiển thị của các job trong `requiredCI.jobs`. Xec kiểm tra một kết quả thành công cho mỗi tên trên lần đẩy mới nhất và kiểm tra rằng lượt chạy (run) và lần thử (attempt) không thay đổi trước khi xuất bản. Đối với một lần thử workflow được chọn riêng, gọi `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` sau khi xác minh mã nguồn của nó. Các kết quả khớp trùng lặp, danh sách job không đầy đủ và các workflow có hơn 100 job sẽ làm dừng bước kiểm tra.

## Xem thêm {#see-also}

- [Các module Ops](./index.md)
- [Tự động hóa đầu tiên](../guides/automation/first-automation.md)
