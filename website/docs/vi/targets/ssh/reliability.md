---
sidebar_position: 8
title: "Độ tin cậy và quyền sở hữu SSH"
description: "Xec quản lý chính sách kết nối, các thao tác có giới hạn và báo cáo lỗi rõ ràng."
slug: "/vi/docs/targets/ssh/reliability"
locale: "vi"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# Độ tin cậy và quyền sở hữu SSH {#ssh-reliability-and-ownership}

Hãy dùng `@xec-sh/core` cho các thao tác hướng mục tiêu và `@xec-sh/ssh` khi ứng dụng cần các kênh tương tác hoặc máy khách SFTP đầy đủ. Các kiểu công khai, bộ điều hợp xác thực và vòng đời thao tác đều thuộc về Xec. Ứng dụng nhập gói SSH thuộc quyền sở hữu và các giao ước của nó; giao thức nội bộ của gói này bắt nguồn từ ssh2. Không yêu cầu tệp thực thi SSH hệ thống hay các kiểu truyền tải riêng biệt. Trang này mô tả API phiên bản 0.13.0 đã phát hành.

## Lệnh và các kết quả không chắc chắn {#commands-and-uncertain-outcomes}

Một lệnh thành công đòi hỏi phải có mã trạng thái thoát hoặc tín hiệu và quá trình chuyển giao kênh hoàn tất. Kênh đóng lại mà không có cả hai điều kiện trên sẽ thất bại với `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'`, và `recoverable: false`. Điều tương tự áp dụng khi kết nối hoặc xác nhận (acknowledgement) bị mất sau khi gửi lệnh. Cả bộ điều hợp lẫn `.retry()` đều không chạy lại thao tác đó. Điều này giúp tránh việc thực thi một thay đổi triển khai hoặc cơ sở dữ liệu hai lần chỉ vì phản hồi của nó bị thất lạc.

Quá trình thiết lập kết nối có thể thử lại trước khi gửi lệnh. Một từ chối mở kênh rõ ràng có thể được thử lại trong một ngân sách giới hạn vì lệnh chưa bắt đầu. Một khi việc thực thi có thể đã bắt đầu, việc khôi phục đòi hỏi phải kiểm tra các tác động của nó hoặc sử dụng một ID thao tác cấp ứng dụng và biên nhận bền vững.

`SSHClient.exec` mặc định giới hạn đầu ra được giữ lại ở mức 10 MiB mỗi luồng. Có thể cấu hình `maxBuffer`, hoặc sử dụng `collectStdout: false` / `collectStderr: false` cùng với các trình tiêu thụ luồng (streaming consumer). Đầu ra UTF-8 được giải mã sau khi lắp ráp gói tin; đầu vào `Buffer` giữ nguyên các byte của nó. `AbortSignal` hủy cả công việc đang xếp hàng lẫn đang chạy. Nó không chứng thực rằng một tiến trình từ xa hoặc các tiến trình con của nó đã kết thúc.

## Truyền tệp được quản lý {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

Các tùy chọn yêu cầu tương tự được áp dụng cho `uploadFile`, `downloadFile` và `uploadDirectory`. `timeoutMs` giới hạn thời gian mở hệ thống con (subsystem); `operationTimeoutMs` đo thời gian không hoạt động của yêu cầu. Tiến trình truyền dữ liệu sẽ gia hạn thời hạn không hoạt động. Việc hủy bỏ hoặc một yêu cầu bị treo sẽ đóng hệ thống con SFTP đó và kết thúc toàn bộ các thao tác đang chờ của nó, mà không đóng các kênh SSH không liên quan. Các luồng tuân thủ cơ chế điều tiết áp lực ngược (backpressure) của bên tiêu thụ; một trình ghi đang mở ở trạng thái rảnh sẽ không bị hết hạn chỉ vì bên gọi chưa cung cấp thêm dữ liệu.

Giá trị mặc định là 15 giây để mở hệ thống con, 30 giây không có tiến trình yêu cầu và 256 yêu cầu/luồng đang chờ cho mỗi hệ thống con. Một thao tác tệp giữ lại kết nối trong nhóm cho đến khi dọn dẹp; việc thu hồi kết nối rảnh của nhóm không thể làm gián đoạn nó. Một lô (batch) bị lỗi sẽ ngừng gửi công việc mới và rút cạn các công việc đã gửi trước khi giải phóng hệ thống con của nó. Các thao tác truyền thư mục cấp cao sẽ reject khi truyền chưa hoàn tất thay vì âm thầm coi một bản sao chép dở dang là thành công.

Các lượt ghi bị gián đoạn sẽ báo cáo một kết quả không xác định: các byte có thể đã tồn tại tại đích. Truyền tệp không phải là các thao tác thay thế nguyên tử, ảnh chụp nhanh (snapshot), giao dịch có thể tiếp tục lại hay sao chép liên máy chủ tự động. Hãy xác minh hoặc xóa các phần đích chưa hoàn chỉnh theo chính sách của ứng dụng trước khi thử lại. Các tệp ẩn và thư mục rỗng được bao gồm; liên kết tượng trưng (symlink) và các tệp đặc biệt không được sao chép. Tên thư mục tải xuống chứa dấu phân tách đường dẫn sẽ bị từ chối. Bên gọi vẫn phải chọn một đích cục bộ đáng tin cậy: các hàm trợ giúp này không phải là hộp cát hệ thống tệp (filesystem sandbox) và không bảo vệ một thư mục cục bộ đang bị sửa đổi đồng thời khỏi việc bị đánh tráo symlink.

## Kết nối và trình lắng nghe đảo ngược {#connections-and-reverse-listeners}

`connectionPool.maxConnections` giới hạn các kết nối sẵn sàng **và các quá trình bắt tay đang diễn ra** (mặc định là 10). Các lệnh, thao tác truyền tệp và đường hầm cục bộ (local tunnel) sẽ nhận một quyền thuê (lease) trước khi kết nối có thể bị thu hồi. Khi đạt giới hạn, Xec có thể thay thế một kết nối rảnh; nếu tất cả các khe đều bận, thao tác mới sẽ thất bại với `ENOBUFS`. Hãy hủy hoặc hoàn tất công việc, hoặc chủ động tăng ngân sách kết nối. Việc tắt tái sử dụng vẫn theo dõi kết nối, áp dụng ngân sách và đóng chúng sau thao tác cuối cùng. `dispose()` mang tính kết thúc và hủy các quá trình bắt tay đang chờ; hãy tạo một bộ điều hợp mới cho một vòng đời mới.

Chẩn đoán nhóm kết nối đếm các kết nối có quyền thuê đang hoạt động là active và các kết nối không có quyền thuê là idle. Gói tin giữ kết nối (keepalive) của giao thức SSH kiểm tra trạng thái sống mà không cần chạy lệnh trên mục tiêu. Các kết nối rảnh hết hạn và trạng thái khóa theo từng mục tiêu của chúng sẽ được thu hồi; việc dọn dẹp không thể tách rời một hàng đợi khóa đang hoạt động.

Một đường hầm đảo ngược (reverse tunnel) sở hữu một **kết nối chuyên biệt**, sử dụng cùng mục tiêu, thông tin xác thực, xác minh máy chủ và ngân sách kết nối như các thao tác khác. Điều này cô lập các yêu cầu SSH toàn cục không chắc chắn khỏi các lệnh và thao tác truyền tệp. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` đợi một cổng được máy chủ xác nhận. `timeoutMs` giới hạn thời gian chờ xác nhận cấp phát sau khi xác thực; `readyTimeout` của kết nối giới hạn quá trình xác thực. Việc hủy bỏ áp dụng cho quá trình thiết lập kết nối và cấp phát, không áp dụng cho một đường hầm đã được trả về; hãy tự đóng đường hầm đó một cách rõ ràng.

`SSHClient.forwardIn(address, port, onConnection, request)` và `forwardInStreamLocal(path, onConnection, request)` sử dụng cùng thời hạn xác nhận mặc định 15 giây. Một sự từ chối rõ ràng từ máy chủ giữ cho kết nối cấp thấp có thể tái sử dụng được. Thời gian chờ hết hạn, ngắt kết nối hoặc hủy bỏ sau khi gửi yêu cầu sẽ báo cáo `SSH_OUTCOME_UNKNOWN` (được Core ánh xạ sang `EXECUTION_OUTCOME_UNKNOWN`) và làm mất hiệu lực kết nối đó, vì trình lắng nghe có thể đã tồn tại từ xa và các phản hồi toàn cục của SSH không có ID yêu cầu. Một phản hồi đến muộn không thể hồi sinh trình lắng nghe. Các bên gọi cấp thấp dùng chung một máy khách phải tính đến lỗi toàn kết nối này; hãy dùng một máy khách chuyên biệt cho các trình lắng nghe đảo ngược.

Một lệnh `close()` thành công sẽ đợi xác nhận hủy liên kết (unbind). Nếu hủy liên kết bị từ chối hoặc hết hạn, handle vẫn thuộc quyền sở hữu và việc đóng có thể được thử lại. `closed` cũng phân giải khi kết nối truyền tải biến mất; điều đó giải phóng **quyền sở hữu cục bộ**, không phải bằng chứng về việc dọn dẹp từ xa ngay lập tức trong trường hợp phân vùng mạng. Không mù quáng lặp lại một lần cấp phát có kết quả không xác định.

## Máy khách tương tác và nâng cao {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

Máy khách cung cấp shell, exec, hệ thống con, chuyển tiếp TCP và Unix-socket, chuyển tiếp đảo ngược, luồng/handle/siêu dữ liệu/tiện ích mở rộng SFTP, xác thực keyboard-interactive, ghim khóa máy chủ (host-key pin) và tác nhân (agent) tùy chỉnh. Nhập `SSHAgent` để triển khai trình ký (signer) dựa trên phần cứng hoặc do ứng dụng kiểm soát; Xec điều hợp nó vào tầng truyền tải của mình. `connection` chỉ công khai các sự kiện vòng đời. Hãy thay thế các lệnh gọi truyền tải trực tiếp bằng `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, các phương thức chuyển tiếp hoặc lệnh. Hãy dispose một máy khách hiện có trước khi kết nối nó tới một máy chủ khác. Các lệnh gọi trực tiếp `SSHAdapter.tunnel` và `reverseTunnel` yêu cầu một đối số mục tiêu rõ ràng; hãy dùng `$.ssh(target).tunnel(...)` để gắn kết mục tiêu tự động. Việc thực thi một lệnh trước đó không còn chọn đích chuyển tiếp nữa.

Sử dụng `stat` để phân biệt giữa tệp bị thiếu và lỗi kết nối. Callback tương thích `exists` cũng cung cấp một lỗi tùy chọn làm đối số thứ hai. Một giá trị boolean phủ định đơn thuần không thể chứng minh rằng tệp không tồn tại.

## Một giao ước kết nối thống nhất {#one-connection-contract}

`$.ssh(...)`, các mục tiêu `SSHAdapter` và `SSHClient.connect(...)` dùng chung `SSHConnectionConfig` của Xec. Socket của tác nhân và các đối tượng `SSHAgent` thuần, trình xử lý keyboard-interactive, dấu vân tay máy chủ rõ ràng, thuật toán và hủy bỏ bắt tay không yêu cầu nhập thư viện truyền tải. Giá trị mặc định của bộ điều hợp cung cấp một chính sách chung; các tùy chọn mục tiêu được định nghĩa sẽ ghi đè lên nó.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

Danh tính nhóm kết nối bao trùm chính sách kết nối hiệu lực, bao gồm danh tính tác nhân/callback và các ràng buộc thuật toán. Các tệp khóa được đọc trước khi thu nhận kết nối, do đó các byte khóa đã xoay vòng không thể mượn kết nối trước đó. Các socket được cung cấp được giữ ở chế độ độc quyền. Một lượt mượn bị hủy không thể thu nhận một socket đã xác thực hiện có. Hết thời gian chờ lệnh sẽ hủy kênh của nó; các lỗi lặp đi lặp lại sẽ cho kết nối nghỉ hưu sau khi những người dùng còn lại của nó kết thúc. Độ tin cậy máy chủ hiện tại được xác thực lại trước mỗi lần tái sử dụng; việc thu hồi một tác nhân hoặc thẩm quyền không tự động dừng hồi tố các thao tác đang hoạt động. Hãy dispose các phiên đó theo chính sách của ứng dụng.

## Tầng truyền tải sở hữu và tạo phẩm phát hành {#transport-patches-and-release-artifacts}

Giao thức và vòng đời cấp thấp thuộc về @xec-sh/ssh. Core ủy quyền cho gói đó; các bản vá phụ thuộc chỉ dành cho thư mục gốc, việc đóng gói tầng truyền tải và các bản sao prepack đặc biệt đã bị loại bỏ. Xem [bảng so sánh](../../ssh/comparison.md) để biết nguồn gốc mã nguồn, các bản sửa lỗi cụ thể và những thay đổi tương thích có chủ đích.

Cổng kiểm tra phát hành SSH cài đặt chính xác các tệp lưu trữ Core và SSH đã được chấp nhận để xuất bản và kiểm tra API công khai, các khai báo nghiêm ngặt (strict declarations) và hành vi trước bên đối diện thù địch (hostile-peer). Trong môi trường phát triển, cùng lệnh đó có thể đóng gói các bản dựng hiện có một lần. Bước chuẩn bị phát hành cung cấp các tệp đã được đóng gói sẵn của nó; bước nghiệm thu không xây dựng lại hay đóng gói lại chúng. Các kiểm tra mạng tổng hợp sử dụng loopback và thời hạn bên ngoài, không dùng Docker hay thông tin xác thực ứng dụng đang hoạt động.

## Xác minh và giới hạn {#verification-and-limits}

Các bài kiểm thử giao thức gốc kiểm tra mật mã, khóa, khung tác nhân (agent framing), đổi khóa (rekeying), tín dụng kênh (channel credit) và các xác nhận SFTP. Các bài kiểm thử vòng đời bao quát việc thiếu callback, hủy bỏ, phản hồi bị mất, hàng đợi giới hạn và đường dẫn hệ thống tệp. Bộ kiểm thử tương thích OpenSSH là một bộ riêng biệt; một fixture bắt buộc không khả dụng là lỗi thiết lập, không phải là một bài kiểm thử đạt.

Đây là các kiểm tra theo kịch bản cụ thể, không phải là tuyên bố rằng mọi lỗi giao thức tiềm ẩn đều đã bị loại bỏ. Việc xuất bản và kích hoạt trên cụm máy (fleet activation) có các ranh giới bằng chứng và phân quyền riêng biệt.

## Xem thêm {#see-also}

- [Thư viện SSH](../../ssh/overview.md)
- [Độ tin cậy và mật mã](../../ssh/security.md)
- [So sánh với ssh2](../../ssh/comparison.md)
