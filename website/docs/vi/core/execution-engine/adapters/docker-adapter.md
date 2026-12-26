---
title: "Bộ điều hợp Docker"
description: "Thực thi lệnh trong các container Docker"
slug: "/vi/docs/core/execution-engine/adapters/docker-adapter"
locale: "vi"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Bộ điều hợp Docker {#docker-adapter}

Bộ điều hợp Docker cho phép thực thi lệnh bên trong các container Docker với khả năng quản lý vòng đời đầy đủ và các tính năng nâng cao.

## Tổng quan {#overview}

Bộ điều hợp Docker (`packages/core/src/adapters/docker/index.ts`) cung cấp khả năng thực thi lệnh trong container cùng với:

- **Quản lý vòng đời container** (tạo, khởi động, dừng, xóa)
- **Tích hợp Docker Compose** cho các ứng dụng nhiều container
- **Quản lý volume và mạng**
- **Truy xuất nhật ký (logs)**
- **Xây dựng và quản lý image**
- **Kiểm tra sức khỏe (health checks)**

## Sử dụng cơ bản {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)`/`$.docker(options)` đều trả về một `ExecutionEngine` thông thường
nhắm tới container đó, với cùng API nối chuỗi như bất kỳ target nào khác. Một
container dùng một lần mặc định sẽ bị xóa sau khi lệnh thoát;
`autoRemove: false` giữ lại trạng thái đã dừng để kiểm tra. Đối tượng tùy chọn
cũng chấp nhận tên, cổng, volume, mạng, nhãn (labels) và entrypoint.
Hãy dùng builder linh hoạt (fluent builder) bên dưới cho các dịch vụ chạy dài và giới hạn tài nguyên.

## Cấu hình container {#container-configuration}

### Làm việc với các container hiện có {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Chạy trong một container đã tồn tại {#running-in-a-container-that-already-exists}

`$.docker({ container })` chạy `docker exec`, do đó các điểm gắn kết (mounts),
mạng và vòng đời của container giữ nguyên như hiện trạng của nó. `volumes` ở đây
sẽ bị từ chối thay vì bị bỏ qua: các điểm gắn kết được cố định khi tạo container,
và việc chấp nhận chúng một cách âm thầm đồng nghĩa với việc lệnh chạy trên một hệ thống tệp
khác với nơi bên gọi tin rằng nó đang ở đó. Hãy cung cấp `image` (hoặc `runMode: 'run'`)
để tạo một container với các điểm gắn kết đó.

`Privileged` và `defaultEnv` của engine được áp dụng trong cả hai chế độ. Trước đây chúng
chỉ đi tới `exec` mà không tới `run`, khiến một cấu hình target mang hai
ý nghĩa khác nhau tùy thuộc vào một chế độ mà không ai chọn tường minh.

### Tạo container mới {#creating-new-containers}

Dạng `$.docker({ image, ... })` thông thường chạy một lệnh được gắn kết (attached). Nó
chuyển tiếp `image`, `container` (tên), `volumes`, `workdir`, `user`, `env`,
`ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` và
`privileged`. Đối với một dịch vụ được quản lý độc lập, hãy dùng fluent builder
trả về bởi `$.docker()` không có tham số:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` chạy `docker run -d` với mọi thứ đã cấu hình cho đến lúc đó, sau đó chính
builder đó có thể `.exec()` các lệnh vào container đang chạy, `.stop()`,
`.restart()` hoặc `.remove()` nó. Không có gì chạy cho đến khi bạn gọi một trong số các phương thức đó —
các lời gọi trên chỉ xây dựng cấu hình.

## Hủy bỏ và quyền sở hữu {#cancellation-and-ownership}

Hợp đồng quyền sở hữu và đối chiếu sau đây khả dụng trong Xec 0.13.0. Nó không được cung cấp bởi gói 0.12.0 cũ hơn.

Chế độ Run tạo container trước, lấy ID bất biến đầy đủ của nó, rồi mới
khởi động nó với stdout/stderr được gắn kết. Handle tiến trình thông thường phơi bày
danh tính đó dưới dạng `handle.resource` (`type: 'docker-container'`, `id`).
`handle.pid` vẫn định danh Docker CLI cục bộ, không phải một tiến trình bên trong container.

Thời gian chờ (timeout), `AbortSignal`, `handle.kill()` và việc giải phóng bộ điều hợp đều chờ cả
lớp truyền tải cục bộ lẫn container thuộc quyền sở hữu kết thúc. Xec kiểm tra trạng thái của Docker,
yêu cầu dừng có giới hạn thời gian cho container vẫn đang chạy, và xác nhận
việc thoát của nó trước khi trả về. Lệnh dừng sử dụng tín hiệu được yêu cầu (mặc định là SIGTERM),
với một giây trước khi Docker leo thang; SIGKILL không có thời gian ân hạn.
Quá trình dọn dẹp dùng chung một ngân sách `managementTimeout` (mặc định 60 giây, cũng được dùng
khi các hạn chót quản lý thông thường bị vô hiệu hóa). Một lỗi quan sát trạng thái,
dừng hoặc xóa vẫn là lỗi, kể cả khi dùng `nothrow`.
Lỗi hết thời gian chờ của lệnh chỉ trở thành mã thoát 124 sau khi có xác nhận đó.

`autoRemove: false` giữ lại container đã dừng. Một container chưa khởi động sẽ bị
xóa khi quá trình tiếp nhận bị gián đoạn, để một lệnh khởi động đang chờ không thể thoát khỏi
việc hủy bỏ. Một lệnh `create` chưa được xác nhận không bao giờ cho phép khởi động; lỗi của nó
báo cáo liệu tài nguyên chưa khởi động thuộc quyền sở hữu đã được đối chiếu và xóa hay chưa,
hay việc dọn dẹp vẫn chưa được xác nhận. Một tên bị thay thế đồng thời không bao giờ là đối tượng bị dọn dẹp.

Nhãn dành riêng `sh.xec.execution` được gán một UUID thao tác duy nhất
trước khi tạo và không thể truyền qua tùy chọn người dùng. Nếu phản hồi tạo
bị mất, Xec đối chiếu nhãn đó trong hạn chót quản lý,
xác minh ID đầy đủ và nhãn, và chỉ xóa một container thuộc quyền sở hữu
vẫn chưa khởi động. Các quan sát danh sách trống không chứng minh được một yêu cầu đang chờ
không bao giờ có thể hoàn tất. Daemon không khả dụng, danh tính mơ hồ, tài nguyên bất ngờ
đang chạy hoặc cạn hạn chót sẽ trả về trạng thái bất định tường minh cùng với
nhãn cần thiết để kiểm tra sau; không có tài nguyên lân cận nào bị nhận nhầm làm của mình.

Chế độ Exec tác động lên một container hiện có mà vòng đời của nó không thuộc quyền sở hữu của Xec.
Dừng lớp truyền tải cục bộ của nó **không** chứng minh rằng lệnh từ xa đã
dừng, và Xec không bao giờ dừng toàn bộ container chỉ để hủy một lệnh exec.
Đối với công việc đòi hỏi hủy bỏ được xác nhận, hãy dùng một container chế độ run thuộc quyền sở hữu
có quyền truy cập mạng hoặc volume cần thiết thay vì một lớp bọc shell trong một
dịch vụ chạy dài. SSH và Kubernetes giữ nguyên hợp đồng truyền tải riêng của chúng;
chúng không nhận bảo đảm quyền sở hữu của Docker.

### Quyền sở hữu bền vững {#durable-ownership}

Lưu bền vững ý định thao tác trước khi thực thi. Đặt `operationId` thành UUID của nó và
`retry: { maxRetries: 0 }`. `onResource(resource, signal)` được chờ (`await`) trước khi tạo
với danh tính daemon và một lần nữa trước khi khởi động với ID container đầy đủ. Lưu bền vững
từng giá trị vào cùng nhật ký (journal). Việc từ chối callback sẽ ngăn hiệu ứng tiếp theo;
signal được truyền vào thực thi hạn chót của lệnh.

`ExecutionResource` chỉ chứa `type`, `operationId`, `daemonId` và `id` tùy chọn.
Sử dụng `assertExecutionResource` để xác thực các giá trị đã lưu bền vững.
`inspectExecution(resource)` là thao tác chỉ đọc. `terminateExecution(resource)` dừng
và xóa duy nhất tài nguyên thuộc quyền sở hữu đã được xác minh. Cả hai đều xác minh ID daemon gốc;
ngữ cảnh thay đổi hoặc daemon không thể truy cập không thể chứng minh sự vắng mặt. Một lệnh tạo
chưa được xác nhận mà không có ID đầy đủ vẫn ở trạng thái không xác định ngay cả khi danh sách kiểm kê trống.

`ExecutionOutcomeUnknownError` mang `code: 'EXECUTION_OUTCOME_UNKNOWN'`,
`kind: 'outcome-unknown'` và bằng chứng tài nguyên định kiểu. Hãy giữ rào chắn vòng đời của
thao tác cho đến khi đối chiếu xong. Một kết quả trả về thông thường ở chế độ run xác nhận
việc dọn dẹp; với `autoRemove: true`, ID đầy đủ đã ghi nhận đã biến mất mà không cần thêm
một yêu cầu kiểm tra nào khác.

Một ID thao tác xác định một lần thử. Việc tiếp nhận và phát lại lũy đẳng (idempotent replay) thuộc về
nhật ký bền vững của bên gọi, không phải một bộ nhớ đệm trong bộ nhớ. Tự động thử lại với
một ID thao tác tường minh sẽ bị từ chối; một lần thử khác đòi hỏi một ID mới và một
kết quả trước đó đã được xác nhận. Exec bên trong một container hiện có không thể cung cấp
hợp đồng quyền sở hữu này.

Đối với công việc bị ràng buộc tài nguyên, hãy dùng một ID image cục bộ bất biến, `pull: 'never'`, và
`resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Các thiết lập này
được thực thi bởi bộ điều hợp run thông thường, không cần một lệnh Docker riêng.

## Quản lý volume {#volume-management}

### Gắn kết volume {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Thao tác volume {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Cấu hình mạng {#network-configuration}

### Chế độ mạng {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Quản lý mạng {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Tích hợp Docker Compose {#docker-compose-integration}

### Làm việc với dự án Compose {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Thao tác Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Hiện tại không có target con `.scale(...)` hay `.service(name)` trên fluent API của compose — hãy mở rộng quy mô bằng cách truyền `--scale` qua một lệnh thô nếu bạn cần (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``),
và kết nối tới một dịch vụ đơn lẻ theo cùng cách bạn kết nối tới bất kỳ container nào, với
`$.docker('<compose-project>_web_1')` hoặc `$.docker().container(name)` sau khi
bạn biết tên container mà Compose đã đặt cho nó.

## Vòng đời container {#container-lifecycle}

### Quản lý vòng đời {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

Không có `.pause()`/`.unpause()` trên fluent builder — hãy tạm dừng container
bằng một lệnh thông thường nếu bạn cần: `` $.docker().run`pause my-app` ``.

### Tắt mượt mà {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` và
`DockerContainer.stop(timeoutSeconds)` chấp nhận một khoảng thời gian ân hạn số nguyên tùy chọn
từ 0 đến 600 giây. Giá trị 0 yêu cầu Docker dừng ngay lập tức. Bỏ qua nó sẽ giữ nguyên
giá trị mặc định đã cấu hình của Docker. Bộ điều hợp cộng thêm khoảng ân hạn tường minh vào
`managementTimeout` của nó (mili giây, mặc định 60.000), để hạn chót yêu cầu của riêng nó
không làm gián đoạn khoảng thời gian tắt được yêu cầu. Bên gọi RPC phải cấp
đủ thời gian cho cả hai khoảng thời gian và chi phí truyền tải.
Cấu hình tường minh `managementTimeout: 0` giữ cho hạn chót yêu cầu
ở trạng thái tắt; nó không tắt khoảng thời gian ân hạn riêng của Docker.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` sử dụng cùng
hợp đồng dừng trước khi xóa danh tính container bất biến đã quan sát được.
Lỗi truyền tải vẫn là kết quả chưa được xác nhận: hãy kiểm tra trạng thái trước khi thử lại.
Việc dừng là một thao tác vòng đời gốc; nó không thay đổi trạng thái mong muốn của một
bộ điều khiển bên ngoài. Một bộ điều khiển như Omnitron có thể khởi động lại container
trong khi stack của nó vẫn được khai báo là đang chạy.

### Kiểm tra sức khỏe {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## Quản lý image {#image-management}

### Xây dựng image {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` chạy quá trình build và phân giải thành tag đã được build. Không có
callback tiến trình theo từng lớp — `.progress()` chỉ chọn kiểu đầu ra
nào của chính Docker (`auto`, `plain`, `tty`) được in ra trong khi build.

### Thao tác image {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Nhật ký (Logging) {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` trên fluent builder vẫn chờ toàn bộ lệnh
`docker logs -f`, vốn không bao giờ tự kết thúc — nó không phù hợp
để theo dõi liên tục. Để truyền phát nhật ký ngay khi chúng xuất hiện, hãy chạy lệnh
trực tiếp và để cơ chế streaming của chính Xec xử lý:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Đối với số liệu thống kê, cũng không có API thống kê chuyên biệt — hãy chạy `docker stats`
theo cách tương tự:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Tùy chọn container nâng cao {#advanced-container-options}

Ephemeral builder bao phủ hầu hết những gì `docker run` cung cấp: giới hạn tài nguyên,
chính sách khởi động lại và một số cờ liên quan đến bảo mật.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Truy vấn container theo nhãn bằng một lệnh thông thường — không có bộ tạo bộ lọc phía Xec: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Xử lý lỗi {#error-handling}

Các lỗi Docker ném ra `DockerError` (gồm `container`, `operation` và
`originalError`) hoặc, đối với lệnh nhắm tới `container` thông thường, `CommandError`
— cả hai đều kế thừa `ExecutionError` và mang thuộc tính `kind` để bạn rẽ nhánh thay vì
phân tích cú pháp thông báo lỗi:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Chi tiết triển khai {#implementation-details}

Bộ điều hợp Docker được triển khai trên các tệp:
- `packages/core/src/adapters/docker/index.ts` — phần triển khai bộ điều hợp chính, cộng các trình trợ giúp compose/build cấp thấp
- `packages/core/src/adapters/docker/docker-fluent-api/` — fluent API được minh họa xuyên suốt trang này (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, một lớp bọc vòng đời cấp thấp hơn được dùng nội bộ

## Xem thêm {#see-also}

- [Bộ điều hợp SSH](/vi/docs/core/execution-engine/adapters/ssh-adapter)
- [Bộ điều hợp Kubernetes](/vi/docs/core/execution-engine/adapters/k8s-adapter)
- [Truyền phát luồng](/vi/docs/core/execution-engine/features/streaming)
