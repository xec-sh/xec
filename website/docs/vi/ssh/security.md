---
title: "Tin cậy và mật mã học SSH"
description: "Hiểu về xác thực máy chủ, thuật toán gốc, giải mã khóa có giới hạn và phạm vi dọn dẹp cục bộ."
slug: "/vi/docs/ssh/security"
locale: "vi"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# Tin cậy và mật mã học SSH {#ssh-trust-and-cryptography}

Mã hóa SSH chỉ xác thực được máy chủ khi khóa của nó được kiểm tra đối chiếu với
một nguồn tin cậy. Trình khách mặc định bật xác minh máy chủ nghiêm ngặt; việc kết
nối tới một máy chủ chưa biết sẽ báo lỗi.

Trang này mô tả bản triển khai đã phát hành 0.13.0. Đây là tài liệu giao ước kỹ
thuật và hướng dẫn rà soát, không phải tuyên bố về chứng nhận bảo mật độc lập.

## Tin cậy máy chủ {#host-trust}

| Chính sách | Hành vi |
| --- | --- |
| `strict` (mặc định) | Yêu cầu phải có sẵn một khóa tin cậy khớp trước đó |
| `accept-new` | Ghi lại khóa chưa từng thấy trước đó; từ chối khóa bị thay đổi hoặc bị thu hồi |
| `off` | Tắt tường minh việc xác thực máy chủ |
| `expectedHostFingerprint` | Yêu cầu mã ghim SHA256 đã được xác minh độc lập |
| `hostVerifier` | Ủy quyền quyết định cho một hàm xác minh trả về boolean/Promise tường minh |

Không thể kết hợp đồng thời mã ghim và trình xác minh tùy chỉnh. Một trong hai
sẽ thay thế hoàn toàn quyết định từ `known_hosts` cho kết nối đó; nó cũng không
tra cứu thêm tệp đó để kiểm tra thu hồi. Trình xác minh tùy chỉnh phải trả về
chính xác `true` mới chấp nhận khóa. Hãy xem `accept-new` như sự tin cậy ở lần sử
dụng đầu tiên, không phải xác minh độc lập. Cả một kết nối thành công lẫn
`SSHClient.probeHostKey` đều không chứng minh tính xác thực của dấu vân tay quan sát được.
`off` chỉ phù hợp cho các fixture dùng một lần cố ý không xác thực.

Tệp tin cậy mặc định là `~/.ssh/known_hosts`; đặt `knownHostsPath` để dùng một
tệp do ứng dụng sở hữu. Các mục OpenSSH dạng văn bản thuần và dạng băm, mẫu tên
máy chủ, phủ định và mục `@revoked` đều được nhận diện. Mục thu hồi luôn thắng
mục cho phép khớp tương ứng. Tên máy chủ DNS được so sánh không phân biệt hoa
thường. Chứng chỉ máy chủ và `@cert-authority` không được tin cậy ngầm định.

Mỗi lần xác minh đều đọc tệp hiện hành. Một pool sẽ xác thực lại kết nối trước
khi cấp lượt thuê mới. Thay đổi cấu hình tin cậy không ngắt các thao tác đang
chạy từ xa; ứng dụng phải tự quyết định cách cho nghỉ các phiên đang hoạt động.

### Ghi ở lần sử dụng đầu tiên {#first-use-writes}

Một tác nhân ghi `accept-new` giữ khóa `<knownHostsPath>.xec-lock`, đọc lại tệp
tin cậy, nối thêm quyết định của nó và đồng bộ tệp xuống đĩa. Các trình xác minh
khác sẽ từ chối tin cậy trong khi bản cập nhật đó đang diễn ra hoặc chưa được
giải quyết. Kết quả ghi, đồng bộ hoặc đóng tệp bị mất sẽ giữ nguyên khóa và báo
`EHOSTKEYSTORE`; không có cơ chế phỏng đoán theo TTL hay PID nào được phép chiếm
quyền khóa đó.

Hãy giữ nguyên tệp chưa được giải quyết và tệp khóa làm bằng chứng. Một lộ trình
khôi phục an toàn là chuẩn bị một tệp tin cậy riêng với các khóa đã xác minh độc
lập, rồi chọn tường minh tệp đó qua `knownHostsPath`. Để dùng lại tệp ban đầu,
cần xác định chắc chắn rằng tiến trình ghi của nó đã dừng hẳn và đối soát mục
chưa chắc chắn trước khi giải phóng đúng khóa đó. Thư viện không có API tự động
mở khóa hay đối soát. Các phần mềm khác cùng ghi vào tệp này phải được điều phối
riêng; khóa của Xec không phải một giao dịch cấp toàn bộ hệ thống tệp.

## Khóa và chữ ký {#keys-and-signing}

Khóa riêng tư được giải mã thực sự chứ không được chấp nhận chỉ vì văn bản trông
giống PEM. Việc phân tích cú pháp, ký và xác minh khóa bất đối xứng PEM sử dụng
mật mã `KeyObject` gốc. Đầu vào công khai chấp nhận PEM không mã hóa, container
khóa riêng tư OpenSSH, dòng khóa công khai OpenSSH và blob khóa công khai nhị
phân của SSH; dữ liệu DER tùy ý không phải định dạng khóa được hỗ trợ. Container
OpenSSH có độ dài trường bị giới hạn và chứa đúng một khóa riêng tư; phần công
khai và riêng tư của chúng phải khớp nhau.

PKCS8 có mã hóa và PEM có mã hóa kiểu cũ bị từ chối trước khi phân tích khóa gốc:
lượng công việc KDF nhúng bên trong chúng không bị giới hạn bởi API runtime. Hãy
dùng container OpenSSH có mã hóa nằm trong các giới hạn bên dưới, hoặc dùng một
SSH agent chịu trách nhiệm mở khóa. PEM chỉ chấp nhận một vỏ khóa công khai/riêng
tư khớp nhau và không bao giờ chuyển tiếp cụm mật khẩu vào bộ phân tích gốc. Dán
nhãn lại cho dữ liệu đã mã hóa không làm bật giải mã gốc. Chính sách tương tự áp
dụng cho xác thực khóa, tệp khóa và chứng thực, bao gồm cả trình xử lý xác thực tùy chỉnh.

Các khóa được hỗ trợ gồm Ed25519, RSA từ 2048–8192 bit và ECDSA P-256/P-384/P-521.
Đầu vào khóa bị giới hạn tối đa 1 MiB. Container OpenSSH có mã hóa còn giới hạn
thêm cụm mật khẩu, salt và số vòng bcrypt: lần lượt là 1024 byte, 16–64 byte và
tối đa 64 vòng. Các khóa vượt quá những giới hạn này sẽ thất bại một cách tường
minh. Quá trình dẫn xuất khóa bcrypt của OpenSSH sử dụng bản triển khai sở hữu
nội bộ có ghi rõ nguồn gốc, dùng SHA512 gốc và bộ vector kiểm thử đã công bố:
thư viện mật mã runtime gốc không lộ ra hàm nguyên thủy của container đó. Không
có gói mật mã bên ngoài hay bản cài đặt SHA bằng JavaScript nào được nạp.

Việc ký và xác minh ECDSA sử dụng chữ ký IEEE-P1363 gốc. Các phương thức
`sign`/`verify` của một khóa đã phân tích dùng định dạng độ rộng cố định `r || s`:
64, 96 hoặc 132 byte cho P-256, P-384 hoặc P-521. Giao thức chuyển đổi định dạng
này một lần sang/từ các số nguyên chuẩn của SSH. Phản hồi từ agent sử dụng định
dạng dây SSH đã khai báo; trình khách không đoán định dạng từ byte đầu tiên của chữ ký.

Socket của agent và giao ước định kiểu `SSHAgent` hỗ trợ ký từ bên ngoài. Trình
khách socket tích hợp giới hạn khung tin ở mức 1 MiB, tối đa 256 danh tính và mỗi
yêu cầu socket tối đa mười giây; thuật toán chữ ký trả về phải khớp với yêu cầu.
`SSHAgent` là một giao diện callback do ứng dụng triển khai, không phải hàm tạo
công khai. Trình ký tùy chỉnh tự sở hữu các callback và chính sách băm được yêu
cầu; việc chuyển tiếp agent còn yêu cầu thêm phương thức `getStream` tùy chọn của
chúng. Cầu nối Pageant/Cygwin và bộ phân tích PPK của PuTTY không thuộc phạm vi
của trình khách này. Kiểm tra chế độ POSIX trên Windows không thể chứng minh tính
an toàn ACL; `checkKeyFilePermissions` báo cáo rõ giới hạn đó.

## Thương lượng giao thức {#negotiation}

| Tầng | Chính sách |
| --- | --- |
| Trao đổi khóa | Curve25519-SHA256; ECDH P-256/P-384/P-521; DH cố định group14-SHA256/group16-SHA512 khi khả dụng |
| Chữ ký máy chủ | Ed25519, ECDSA và RSA-SHA256/SHA512 |
| Mã hóa gói tin | AES-128-GCM và AES-256-GCM |
| Mã hóa gói tin tùy chọn | OpenSSH ChaCha20-Poly1305 chỉ sau khi kiểm tra năng lực gốc và kiểm tra đáp án đã biết |
| Nén | `none` |

Trình khách không đề xuất chữ ký SHA1, DSA, CBC, RC4, AES-CTR qua thương lượng
hay nén zlib. AES-CTR vẫn có thể được dùng để giải mã một container khóa đã mã
hóa; nó không được đề xuất làm mật mã truyền tải. Các mục `known_hosts` dạng băm
của OpenSSH dùng định dạng HMAC-SHA1 theo đặc tả để tra cứu tên máy chủ cục bộ,
không phải chữ ký mạng.

OpenSSH ChaCha20-Poly1305 có quy tắc đóng khung và nonce khác với
ChaCha20-Poly1305 của IETF. Bản triển khai đòi hỏi ChaCha20 và Poly1305 thô ở mức
gốc; nó không thay thế bằng API AEAD của IETF hay giải pháp dự phòng mật mã bằng
JavaScript. Do đó mức độ khả dụng phụ thuộc vào từng runtime. AES-GCM vẫn là lộ
trình phổ biến.

Các gói tin được xác thực trước khi chuyển giao. Bộ đếm được đặt chỗ trước khi
các callback có thể gây ra ghi lồng nhau. Cửa sổ nhận, kích thước gói kênh và
hàng đợi đổi khóa lại (rekey) đều có giới hạn. Trình khách thực hiện đổi khóa lại
theo thời gian sống và chấm dứt nếu một lần đổi khóa không được xác nhận trong thời hạn.

## Phạm vi của các đảm bảo {#scope-of-the-guarantees}

Mã hóa không làm cho đầu ra từ xa trở nên đáng tin cậy hay cấp quyền dùng nó làm
lệnh, đường dẫn hoặc quyết định triển khai. Hãy thực thi việc phân quyền trong ứng
dụng tiêu thụ kết quả. Xác nhận SFTP không mang lại giao dịch nguyên tử trên nhiều
tệp. Mất truyền tải không chứng minh rằng một lệnh hay thao tác ghi đã được hoàn tác.

Các kiểm thử hồi quy giao thức gốc và kiểm thử đối tác độc lập kiểm chứng các
nhánh được hỗ trợ. Chúng không chứng minh mọi đối tác, nhà cung cấp FIPS, hệ điều
hành hay đầu vào thù địch đều an toàn. Mục [so sánh](./comparison.md) tách bạch
rõ các tính năng kế thừa, chính sách mới, khả năng tương thích đã gỡ bỏ và các kiểm
tra hồi quy cụ thể.

## Xem thêm {#see-also}

- [Kết nối và lỗi](./connections.md)
- [So sánh với ssh2](./comparison.md)
- [Mật mã học Node.js](https://nodejs.org/api/crypto.html)
- [Các phần mở rộng giao thức OpenSSH](https://www.openssh.com/specs.html)
