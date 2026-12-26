---
title: "So sánh với ssh2"
description: "So sánh dựa trên bằng chứng giữa @xec-sh/ssh và ssh2 1.17.0, bao gồm các bản vá bảo mật, thay đổi API và các giới hạn có chủ đích."
slug: "/vi/docs/ssh/comparison"
locale: "vi"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# So sánh với ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` kế thừa phần triển khai giao thức truyền tải nội bộ từ
[ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0).
Gói này kết hợp nền tảng giao thức đó với các cơ chế kết nối, xác thực tin cậy,
truyền luồng và quản lý quyền sở hữu trước đây được duy trì bên trong Xec Core.
Client cấp cao cũng giữ nguyên ghi nhận bản quyền MIT cho nguồn gốc
[node-ssh](https://github.com/steelbrain/node-ssh).

Bảng so sánh dưới đây đối chiếu bản phát hành thượng nguồn đã ghim đó với mã
nguồn 0.13.0 đang phát triển của Xec. Nó không khẳng định rằng dự án thượng nguồn
bị bỏ rơi, không khẳng định mọi commit về sau của thượng nguồn đều có cùng
khiếm khuyết, và cũng không xem Xec là bản thay thế trực tiếp tương thích hoàn
toàn. [PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json)
ghi lại nguồn gốc và chuỗi bản vá đã rà soát; các thông báo của thượng nguồn vẫn
được giữ nguyên trong gói.

## Khác biệt về kiến trúc {#architectural-differences}

| Khía cạnh | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Phạm vi | Client, server và các agent trợ giúp | Kết nối client, channel, SFTP, pooling và chuyển tiếp cổng |
| API công khai | API transport dùng event/callback; khai báo TypeScript bên ngoài | ESM, hợp đồng TypeScript tự sở hữu, thao tác Promise và stream định kiểu |
| Độ tin cậy máy chủ | Bên gọi tự cung cấp chính sách xác minh | Mặc định kiểm tra `known_hosts` nghiêm ngặt; pin tường minh hoặc bộ xác minh tùy chỉnh |
| Kết nối | Bên gọi tự quản lý việc tái sử dụng và thu hồi | Cơ chế lease, giữ chỗ dung lượng, trạng thái tin cậy hiện hành và danh tính khóa |
| Tác động từ xa | Ứng dụng tự diễn giải các sự kiện transport | Ghi nhận tường minh kết quả chưa xác định; không tự động chạy lại lệnh |
| Phân phối mật mã | Native binding tùy chọn và nhánh JavaScript | Mật mã của runtime; dẫn xuất khóa OpenSSH tự sở hữu; không addon hay bước build khi cài |
| Thuật toán | Bao gồm các thuật toán tương thích cũ và nén dữ liệu | Chính sách hẹp có kiểm tra năng lực; xem [thỏa thuận thuật toán](./security.md#negotiation) |
| Tích hợp | Bên sử dụng tự xây dựng lớp quản lý quyền sở hữu | Core ủy quyền toàn bộ cơ chế SSH cho cùng gói độc lập này |

Thượng nguồn vốn đã cung cấp ghép kênh SSH thực thụ, PTY, SFTP, chuyển tiếp
cổng và cơ chế backpressure. Những năng lực đó được kế thừa và tinh chỉnh lại,
chứ không phải phát minh mới của bản fork này. Điểm thay đổi nằm ở quyền sở hữu,
chính sách được hỗ trợ, hợp đồng công khai và tiêu chuẩn kiểm định. Xem thêm
[API](https://github.com/mscdex/ssh2/tree/v1.17.0#api) và
[phần triển khai mật mã](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js)
của thượng nguồn.

## Các bản vá và kiểm chứng cụ thể {#concrete-fixes-and-checks}

Các trường hợp sau đều có bài kiểm tra hồi quy cụ thể. Một báo cáo lỗi ở thượng
nguồn chỉ mang tính bối cảnh; một kiểm tra đạt yêu cầu phải thực thi trực tiếp
trên phần triển khai thực tế của phiên bản ứng viên.

| Ranh giới | Lỗi cần xử lý | Hành vi bắt buộc |
| --- | --- | --- |
| Mở channel | Kích thước gói tin bằng 0 có thể làm nghẽn tiến trình gửi ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Từ chối các tham số channel không hợp lệ từ phía đối tác |
| Hạn mức nhận | Dữ liệu vượt ngưỡng có thể đẩy cửa sổ về số âm ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Từ chối các byte dư thừa trước khi chuyển giao; bảo toàn hạn mức hợp lệ |
| Hạn mức gửi | Điều chỉnh cửa sổ có thể gây tràn dải giá trị giao thức | Từ chối tràn số; không thổi phồng hạn mức khả dụng |
| Lệnh ghi đang chờ | Đóng channel có thể khiến bộ ghi trong hàng đợi treo vĩnh viễn ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Kết thúc các lệnh ghi thuộc quyền sở hữu khi đóng kết cuối |
| Mã hóa gói tin | Các lệnh ghi lồng nhau có thể dùng lại trạng thái nonce khả biến ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Đặt trước trạng thái nonce/counter trước khi gọi callback |
| Đóng SFTP | Thao tác đóng từ phía server có thể thiếu xác nhận ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Phản hồi một lần và hoàn tất các thao tác đang chờ |
| Luồng SFTP | OPEN/CLOSE đang chờ và thao tác hủy có thể bỏ lửng handle | Bảo toàn xác nhận và quyền sở hữu việc dọn dẹp |
| Độ tin cậy máy chủ | Quyết định lưu cache, mục bị thu hồi và xung đột dùng lần đầu | Quan sát trạng thái thu hồi hiện hành; tuần tự hóa và xác nhận ghi lần đầu |
| Mẫu tên máy chủ | Biểu thức chính quy quay lui có thể chiếm dụng toàn bộ CPU | Khớp ký tự đại diện có giới hạn |
| Giải mã khóa | Văn bản có hình thức giống PEM có thể bị nhận nhầm là khóa hợp lệ | Giải mã và xác thực vật liệu khóa thực sự |
| Ký qua agent | Khung dữ liệu quá khổ hoặc thuật toán trả về không khớp | Giới hạn đầu vào và xác thực hợp đồng chữ ký |
| Điều phối lệnh | Mất thông báo hoàn tất có thể bị nhầm là lỗi an toàn | Báo cáo kết quả chưa xác định và cấm chạy lại mù quáng |

Không phải mọi dòng trên đều là lỗi của thượng nguồn. Độ tin cậy máy chủ, cơ
chế lease kết nối, truy cập tệp khóa và phân loại kết quả cũng đồng thời khắc
phục hoặc hợp nhất lớp bao bọc trước đây của Xec. Việc phân biệt rõ điều này rất
quan trọng khi đánh giá cả nguồn gốc lẫn mức độ tác động.

## Các thay đổi tương thích có chủ đích {#intentional-compatibility-changes}

Gói này không cung cấp `Server`, `HTTPAgent`, `HTTPSAgent`, cầu nối Pageant hay
cầu nối Cygwin công khai. Nó không giữ các nhánh tương thích Node cũ, PuTTY PPK,
chữ ký SHA1, DSA, CBC/RC4 hoặc cơ chế nén. Cũng không có đường dẫn import công
khai nào đi thẳng vào wire engine.

Một số tệp giao thức nội bộ từ thượng nguồn vẫn là JavaScript; các khai báo API
công khai được duy trì bằng TypeScript. Gói này không được mô tả là một bản
viết lại hoàn toàn bằng TypeScript. Nó không có phụ thuộc runtime npm bên ngoài
nào. Chữ ký IEEE-P1363 gốc giúp loại bỏ phụ thuộc ASN.1; phần triển khai bcrypt
OpenSSH phạm vi hẹp, có ghi nhận nguồn sử dụng SHA512 gốc thay cho TweetNaCl.
Mã nguồn kế thừa vẫn được ghi nhận đầy đủ trong các tệp giấy phép và provenance.

Một máy chủ yêu cầu thuật toán đã bị loại bỏ sẽ thất bại ở bước thỏa thuận. Hãy
sửa chính sách của máy chủ đó hoặc chọn một client khác được phê duyệt tường
minh; không có cơ chế lùi về chế độ tương thích ngầm.

## Di chuyển ứng dụng {#migrating-an-application}

| Cách dùng trước đây | API hiện tại |
| --- | --- |
| `new ssh2.Client()` và callback `ready` | `await new SSHClient().connect(config)` |
| `NodeSSH` của Xec từ `@xec-sh/core/ssh` | `SSHClient` từ `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| Tự nối chuỗi `cwd` hoặc argv ở mức thấp | `$.ssh(target).cd(path)` và tagged template của Core |
| Handle transport thô | Các phương thức channel/subsystem/forwarding định kiểu |
| Map kết nối tự quản trong từng ứng dụng | `SSHConnectionPool` và các lease tường minh |
| Bản vá pnpm chỉ đặt ở thư mục gốc | Mã nguồn tự sở hữu và gói lưu trữ SSH phát hành thông thường |
| Suy diễn thành công sau khi ngắt kết nối | Kiểm tra kết quả, đối chiếu trạng thái từ xa rồi mới quyết định |

Các bộ xác minh máy chủ tùy chỉnh nhận vào byte khóa thô và trả về boolean hoặc
Promise. Tùy chọn chọn hàm băm và các overload callback transport đã bị loại bỏ.
Không nên mang nguyên xi `hostVerifier: () => true` sang cho tiện: hãy cấp sẵn
known hosts hoặc một mã ghim đã được xác minh độc lập.

Không có tuyên bố vượt trội nào về thông lượng hay tốc độ khởi động được đưa ra
khi thiếu số đo tương đương. Ít lớp sở hữu hơn và không có bước build native
khi cài đặt là những thay đổi về mặt cấu trúc; độ trễ thực tế phụ thuộc vào
runtime, máy chủ và khối lượng công việc.

## Ranh giới kiểm chứng {#verification-boundaries}

Mã nguồn bao gồm các bài kiểm thử crypto/key/agent/giao thức gốc, một fixture
máy chủ ssh2 độc lập, các bài kiểm thử hồi quy kết nối và hủy bỏ, cùng một
cổng kiểm tra phía người dùng đóng gói (packed-consumer gate). Cổng kiểm tra này
bắt buộc phải cài đặt đúng các gói lưu trữ Core và SSH sắp phát hành, thay vì
đóng gói lại một biến thể chưa qua kiểm định.

Các kiểm tra tương tác giữa các runtime và bài kiểm thử trên mã nguồn không
thay thế được CI trên Linux/Windows hay bước nghiệm thu artifact đã cài đặt.
Một cổng phát hành đạt chuẩn chỉ chứng nhận cho đúng những byte và kịch bản đó,
không chứng nhận cho mọi đối tác có thể tồn tại hay toàn bộ hệ thống sản xuất.

## Xem thêm {#see-also}

- [Thư viện SSH](./overview.md)
- [Độ tin cậy và mật mã](./security.md)
- [Channel và tệp](./channels-and-files.md)
- [Phát hành đã xác minh](../ops/release.md)
