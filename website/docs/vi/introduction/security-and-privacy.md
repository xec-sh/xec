---
title: "Bảo mật và quyền riêng tư"
description: "Trách nhiệm của Xec đối với việc thực thi, dữ liệu, các dependency và xử lý lỗi."
slug: "/vi/docs/introduction/security-and-privacy"
locale: "vi"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Bảo mật và quyền riêng tư {#security-and-privacy}

Xec được xây dựng cho các kỹ sư và agent vận hành trên những hệ thống mà việc
chọn nhầm target, rò rỉ thông tin xác thực hoặc thử lại mơ hồ đều có thể dẫn
đến hậu quả thực tế. Bảo mật và quyền riêng tư gắn liền với hợp đồng thực thi,
kiến trúc gói và quy trình phát hành của Xec.

Xec chịu trách nhiệm về mã nguồn, các artifact phân phối và hành vi của chính
mình. Điều này bao gồm các đích mạng mà nó lựa chọn, mã mà nó nạp, dữ liệu mà
nó ghi hoặc phát ra, quyền hạn mà nó thực thi và các kết quả mà nó báo cáo.
Việc gọi một chương trình bên ngoài không miễn trừ trách nhiệm nếu làm mất kết
quả hoặc mô tả sai tác động của chương trình đó.

## Kiểm soát thực thi và dữ liệu {#control-over-execution-and-data}

| Ranh giới | Trách nhiệm của Xec |
| --- | --- |
| Target | Thực thi trên đúng adapter và target đã chọn; tuyệt đối không thay thế bằng thực thi cục bộ sau khi kết nối từ xa thất bại. |
| Danh tính host | Xác minh host SSH theo mặc định và báo rõ khi danh tính bị thay đổi hoặc chưa biết. |
| Nạp module | Giữ việc phân giải cục bộ ở phạm vi cục bộ. Xec 0.13.0 xác minh đồ thị phụ thuộc từ xa trước khi thực thi và bảo toàn các chốt tin cậy bất biến dưới tác động của nhiều tiến trình ghi đồng thời. |
| Thao tác mạng | Hiển thị tường minh các target từ xa, nguồn module, registry và đích phát hành trong thao tác được gọi. |
| Thông tin xác thực | Tách biệt việc ẩn thông tin nhạy cảm trong log chẩn đoán khỏi payload của ứng dụng; bảo toàn chính xác payload ở những nơi API cam kết. |
| Kết quả | Phân biệt kết quả đã hoàn tất với trường hợp mất xác nhận, dọn dẹp thất bại và các tác động từ xa chưa xác định. |
| Phát hành | Phát hành đúng các byte của bản lưu trữ (archive) đã được chấp nhận; việc tiếp tục lại quá trình phát hành không được phép build lại chúng. |

Mã nguồn không chứa trình thu thập dữ liệu đo từ xa (telemetry) do Xec vận hành
hay dịch vụ tự động gửi báo cáo sử dụng. Các sự kiện của engine là các hook
hướng tới ứng dụng: các bên đăng ký lắng nghe, script, plugin và công cụ được
gọi có thể truyền dữ liệu và chạy với quyền hạn của bên gọi. Trang web tài liệu
và các lệnh riêng của người dùng có ranh giới triển khai và dữ liệu tách biệt.

## Dependency là một phần của sản phẩm {#dependencies-are-part-of-the-product}

Mục tiêu kiến trúc là **không có runtime dependency npm của bên thứ ba trong
các gói Xec được phân phối**. Việc đóng gói (bundle) một dependency vào bên
trong không đáp ứng được mục tiêu đó. Các công cụ phát triển và thẩm định được
theo dõi riêng; chúng không được phép bị bỏ sót khỏi quá trình rà soát chuỗi
cung ứng của bản phát hành.

Mục tiêu này chưa được hoàn thiện hoàn toàn. Mã nguồn đang phát triển vẫn còn
khai báo các gói runtime bên ngoài:

| Bên sở hữu | Các gói runtime bên ngoài còn lại |
| --- | --- |
| Loader | Chuyển đổi mã TypeScript/JavaScript |
| Ops | Phân tích môi trường, trình trợ giúp hệ thống tệp, globbing, YAML, phiên bản ngữ nghĩa (semver) và xác thực lược đồ |
| CLI | Phân tích tham số lệnh, trình trợ giúp hệ thống tệp, globbing, YAML và xác thực lược đồ |

Kit và SSH hiện đã không còn runtime dependency bên ngoài. Kit tự sở hữu các
thành phần điều khiển terminal; SSH sử dụng mật mã học gốc (native cryptography)
và tự sở hữu trình giải mã khóa OpenSSH có giới hạn biên. Core phụ thuộc vào
gói SSH tự chủ này. Testing cũng khai báo peer dependency là trình chạy kiểm
thử; đây không phải là thành phần thực thi trong production. Bản kê khai gói
(package manifest) và đồ thị phụ thuộc của archive đã chuẩn bị mới là nguồn xác
thực chuẩn. Bảng này mô tả các phần việc đang tiến hành, không phải sự miễn trừ
hay tuyên bố rằng việc loại bỏ dependency đã hoàn tất.

Sử dụng các thành phần gốc của runtime khi chúng đáp ứng được hợp đồng yêu cầu.
Khi cần tự triển khai, hãy giữ nguyên nguồn gốc mã nguồn và giấy phép, thu hẹp
phạm vi và thẩm định rõ các ranh giới lỗi của nó. Việc chỉ sao chép hoặc đổi
tên một thư viện không tạo nên chất lượng sở hữu. Các định dạng mật mã phải giữ
khả năng tương tác và không được phép phát sinh các thuật toán dự phòng yếu hơn.

## Bảo đảm cho agent và người vận hành {#agent-and-operator-guarantees}

Một lệnh do agent sinh ra là đầu vào không đáng tin cậy cho đến khi ứng dụng cấp
quyền cho thao tác đó. Một giá trị đã định kiểu, một phiên đăng nhập SSH thành
công hay chỉ dẫn trong kho mã nguồn không tự động cấp thêm quyền hạn. Hãy ràng
buộc target, tham số, artifact và thông tin xác thực trước khi điều phối chạy.

Quá thời gian chờ hoặc ngắt kết nối socket không chứng minh được rằng thao tác
ghi từ xa đã được hoàn tác. Xec phải bảo toàn sự bất định đó. Trong bản phát
hành 0.13.0, `.nothrow()` cho phép kiểm tra kết quả của một lệnh thực sự đã
hoàn tất; nó không bịa ra mã thoát cho các lỗi truyền tải hay lỗi quyền sở hữu.
Hãy đối soát các tác động chưa chắc chắn trước khi quyết định xem việc thử lại
có an toàn hay không.

Các script và plugin của Xec thực thi với quyền hạn của tiến trình máy chủ.
Chúng không phải là ranh giới cô lập cho mã độc hại. Những môi trường triển khai
yêu cầu cô lập phải cung cấp tài khoản, container hoặc chính sách hệ điều hành
với đúng quyền hạn dự kiến.

## Bằng chứng và giới hạn {#evidence-and-limits}

Một cam kết có thể thực thi được phải chỉ rõ phạm vi, hành vi mặc định, hành vi
khi lỗi và bài kiểm thử của nó. Đối với SSH, điều này bao gồm các bài kiểm thử
với máy ngang hàng độc hại (hostile-peer), thay đổi khóa tin cậy, phân tích cú
pháp có giới hạn, hủy bỏ và kiểm tra đúng cặp archive Core/SSH đã cài đặt. Các
tuyên bố được công bố phải mô tả bản phát hành đã được thẩm định, không phải một
thay đổi mã nguồn chưa hoàn thiện.

Runtime, hệ điều hành và các chương trình do người vận hành chọn nằm ngoài phần
cài đặt của Xec. Các khả năng bắt buộc của chúng là những tiền điều kiện tường
minh. Trong ranh giới của chính mình, Xec vẫn chịu trách nhiệm xác thực các khả
năng đó và báo cáo lỗi mà không che giấu chúng.

## Xem thêm {#see-also}

- [Thực hành bảo mật và xử lý thông tin xác thực](../guides/advanced/security.md)
- [Độ tin cậy và mật mã học SSH](../ssh/security.md)
- [So sánh SSH với ssh2](../ssh/comparison.md)
- [Tính toàn vẹn của module từ xa](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Các bản phát hành đã xác minh](../ops/release.md)
