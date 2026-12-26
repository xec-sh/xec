---
sidebar_position: 2
title: "Vòng đời Container Docker"
description: "Quản lý vòng đời container Docker với Xec"
slug: "/vi/docs/targets/docker/container-lifecycle"
locale: "vi"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Vòng đời Container Docker {#docker-container-lifecycle}

Hai fluent builder bao phủ vòng đời container: `$.docker().container(name)` dành cho container đã tồn tại (hoặc sẽ tồn tại), và `$.docker().ephemeral(image)` dành cho container được tạo mới từ một image. Cả hai đều bắt đầu từ `$.docker()` không đối số, và cả hai đều triển khai cùng một bề mặt API `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — nhưng các tùy chọn mà mỗi builder thực sự áp dụng thì khác nhau, được trình bày chi tiết dưới đây.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Container bền vững (Persistent) {#persistent-containers}

`.container(name)` nhắm tới một container theo tên. Các setter thực sự ảnh hưởng đến lời gọi `exec`/`run` của nó là `.workdir()`, `.user()`, `.env()`/`.addEnv()` và `.lifecycle()`:

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` và `.entrypoint()` cũng có mặt trên builder này (kế thừa từ lớp cơ sở dùng chung với ephemeral builder) nhưng không có tác dụng trên một container bền vững — không có gì trong `.exec()`/`.start()`/`.stop()` đọc chúng. Chúng chỉ có ý nghĩa với `.ephemeral()`.

## Container tạm thời (Ephemeral) {#ephemeral-containers}

`.ephemeral(image)` xây dựng một lời gọi `docker run`. Mọi setter dưới đây đều đi tới lệnh thực tế:

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` quyết định cách `.exec()` hoạt động. Khi đã được đặt tên **và** khởi chạy, `.exec()`/`.run` sẽ exec vào chính container đang chạy đó, giống như persistent builder:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Trước khi `.start()` gán tên, lệnh `.exec()` của một builder chưa đặt tên sẽ chạy một lệnh dùng một lần `docker run --rm ... sh -c '<command>'` — tạo một container mới cho mỗi lần gọi:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Đối với các lệnh lặp lại, hãy gọi `.start()` một lần. Một dịch vụ chưa đặt tên sẽ nhận được tên tự động sinh có thể truy cập qua `.build().name`. Việc thực thi và dọn dẹp sau đó sẽ nhắm tới dịch vụ đó. Gọi `.start()` trên một dịch vụ đã dừng đang tồn tại sẽ khởi động lại danh tính Docker đã ghi nhận của nó. Một builder đã đặt tên yêu cầu target của nó phải tồn tại trước khi `.exec()` có thể chạy.

`status()` báo cáo trạng thái Docker quan sát được. Ephemeral builder suy ra `running`, `healthy` và các `endpoints` được công bố từ cùng một lần kiểm tra (inspect), bao gồm cả health check định nghĩa trong image và các cổng được cấp phát động. Callback `lifecycle({ healthCheck })` tùy chọn cung cấp trạng thái sẵn sàng ở tầng ứng dụng. Lỗi đọc inventory và phản hồi sai định dạng sẽ bị từ chối. Sự vắng mặt được xác nhận sẽ trả về `info() === null` và `isRunning() === false`.

## Thực thi lệnh {#executing-commands}

Cả hai builder đều cung cấp cùng hai quy ước gọi:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Chờ trạng thái sẵn sàng {#waiting-for-readiness}

`.waitForReady(timeout?)` mặc định là 30000ms. Ephemeral builder quan sát trạng thái đang chạy và health check của container, bao gồm các kiểm tra kế thừa từ image của nó. Callback `lifecycle` `healthCheck` được cung cấp sẽ xác định trạng thái sẵn sàng của ứng dụng. Một container không có health check được coi là sẵn sàng ngay khi đang chạy. Persistent builder chỉ chờ trạng thái đang chạy.

`DockerAdapter.waitForHealthy(container, timeout?)` ở tầng thấp hơn thì nghiêm ngặt hơn — nó thăm dò trực tiếp `State.Health.Status` của `docker inspect` và chỉ phân giải khi đạt `"healthy"`. Nếu container không có `HEALTHCHECK` (đặt trên image hoặc truyền cho `runContainer`), trạng thái sức khỏe không bao giờ được báo cáo và lời gọi này chỉ chờ hết thời gian rồi ném lỗi.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## Adapter bên dưới {#the-adapter-underneath}

Các lời gọi `.exec()` có tên sử dụng `DockerAdapter`, có thể truy cập trực tiếp qua `$.getAdapter('docker')`. Các lệnh vòng đời sử dụng execution engine của máy chủ đã cấu hình và cùng bộ phân tích danh tính container với adapter. Nó ở tầng thấp hơn — dùng tên container thuần và đối tượng tùy chọn, không nối chuỗi (chaining) — nhưng có một vài tính năng mà builder không có: `getStats()`, và tạo/khởi chạy hai bước thay vì chỉ dùng lệnh `run` gộp chung.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` trả về JSON đã phân tích từ `docker stats --no-stream --format json <container>` — dòng phẳng theo từng container của CLI (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, cộng với `Container`/`ID`/`Name`), đã được định dạng sẵn thành chuỗi dễ đọc cho người dùng. Nó không phải dạng lồng nhau `cpu_stats`/`memory_stats`/`precpu_stats` từ Docker Engine HTTP API — không cần tính toán ở mức byte trên kết quả, chỉ cần đọc các trường.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Tự động tạo và dọn dẹp {#auto-creation-and-cleanup}

Được cấu hình một lần qua `configure({ adapters: { docker: { autoCreate: {...} } } })` (xem [Cấu hình Adapter](./overview.md#adapter-configuration)): lần exec đầu tiên vào một tên container chưa tồn tại sẽ tự động tạo ngầm và khởi chạy một container từ `autoCreate.image`, và `dispose()` sẽ xóa mọi container được tạo theo cách này nếu `autoCreate.autoRemove` được bật.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Xử lý lỗi {#error-handling}

Một thao tác dừng hoặc xóa bị từ chối sẽ reject và giữ nguyên thông tin lỗi cho bên gọi. `afterStop` chỉ chạy sau khi việc dừng được xác nhận hoặc xác nhận container không tồn tại. Thao tác xóa phân giải ID container bất biến trước khi thay đổi trạng thái và xác minh sự vắng mặt sau đó. Một container thay thế có cùng tên sẽ được báo cáo tường minh.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

Ở chế độ exec không có `autoCreate`, một container vắng mặt sẽ reject trước khi
thực thi lệnh. `.nothrow()` chỉ thay đổi cách xử lý một lệnh đã hoàn thành với mã thoát khác 0; nó
không chuyển đổi lỗi phân giải target hoặc lỗi truyền tải thành một kết quả giả lập.

## Xóa có xác nhận {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` phân giải tham chiếu dựa trên một
inventory Docker thành công, xóa ID bất biến đó và xác nhận sự vắng mặt trước khi
phân giải (resolve). Một container vốn đã vắng mặt là một thành công lũy đẳng. Một daemon
không khả dụng hoặc lỗi phân quyền không thể bị diễn giải thành sự vắng mặt. Nếu một container
khác thay thế tên ban đầu trong quá trình xóa, thao tác sẽ reject và
giữ nguyên container thay thế đó. Bên gọi cần làm mới inventory của mình trước khi
thử lại một thao tác bị xung đột.

Trên `main`, các bước kiểm tra danh tính chỉ đọc tên container và ID đầy đủ. Docker có thể
phân giải target trong khi lớp ghi (writable layer) của một container khác đang được xóa.

Để tắt có trật tự trước khi xóa, hãy sử dụng
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Cả hai bước đều nhắm tới cùng một ID bất biến. Lệnh dừng thất bại sẽ ngăn cản việc xóa.
Thời gian chờ lệnh quản lý đã cấu hình vẫn áp dụng; khoảng thời gian ân hạn (grace period) không
cho phép một lệnh chạy vô thời hạn. Mặc định vẫn là xóa trực tiếp, chỉ xóa cưỡng bức
khi đối số thứ hai là `true`.

## Quyền sở hữu bền vững khi hủy lệnh {#durable-ownership-during-cancellation}

Đối với thực thi Docker dùng một lần, hãy cung cấp một operation UUID ổn định và lưu bền vững từng
callback `onResource(resource, signal)` trước khi trả về. Xec đăng ký Docker
daemon và danh tính thao tác trước khi tạo, sau đó là ID container bất biến
trước khi thực thi. Quá trình khôi phục sử dụng chính danh tính đó thông qua `inspectExecution`
và `terminateExecution`; nó không lặp lại lệnh ban đầu.

**Thay đổi mã nguồn chưa phát hành:** khi Docker tạo một container nhưng phản hồi của nó bị
mất, Xec cũng await việc đăng ký ID được khôi phục trước khi xóa
container chưa được khởi chạy. Việc ghi danh tính sau khi tạo sử dụng một tín hiệu khôi phục
có giới hạn thời gian riêng, vì vậy việc hủy lệnh không làm mất đi bằng chứng
cần thiết để xác minh quá trình dọn dẹp. Hãy tuân theo tín hiệu của callback thay vì thay thế bằng
tín hiệu đã bị hủy của lệnh.

Nếu việc ghi danh tính thất bại hoặc vượt quá thời hạn, trạng thái thực thi vẫn là một
kết quả chưa xác định (unknown outcome) và container chưa được khởi chạy sẽ được giữ lại để đối soát.
Nó không được khởi chạy cũng như không bị xóa âm thầm. Một inventory rỗng mà không có
ID đã ghi nhận trước đó vẫn không thể chứng minh rằng một yêu cầu tạo bị trễ sẽ
không bao giờ hoàn thành. Những thay đổi này ngăn chặn việc phát sinh các biên nhận mất danh tính mới; chúng không thể
tái tạo bằng chứng bị thiếu từ biên nhận được tạo bởi một phiên bản cũ hơn.

## Chủ đề liên quan {#related-topics}

- [Tổng quan về Docker](./overview.md) - Các kiến thức cơ bản về Docker target
- [Tích hợp Compose](./compose-integration.md) - Hỗ trợ Docker Compose
- [Quản lý Volume](./volume-management.md) - Quản lý volume
- [Mạng (Networking)](./networking.md) - Mạng container
