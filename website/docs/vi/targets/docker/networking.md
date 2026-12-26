---
sidebar_position: 3
title: "Mạng Docker"
description: "Cấu hình và quản lý mạng container với Xec"
slug: "/vi/docs/targets/docker/networking"
locale: "vi"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Mạng Docker {#docker-networking}

Việc công bố cổng (port publishing) và tham gia mạng (network membership) đều là các thiết lập tại thời điểm chạy `docker run`, vì vậy chúng nằm trên trình dựng container tạm thời (ephemeral container builder), không nằm trên cú pháp rút gọn exec/run thông thường `$.docker({...})`. Bản thân việc quản trị mạng (`create`/`connect`/`disconnect`/`inspect`) là một handle riêng tách ra từ `$.docker()`.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().network('app-network').create({ driver: 'bridge' });

await $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .network('app-network')
  .ports(['80:80'])
  .start();
```

## Cổng (Ports) {#ports}

Chỉ trình dựng tạm thời mới hỗ trợ công bố cổng:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` nối trực tiếp các chuỗi thô vào cờ `-p`, vì vậy bất cứ thứ gì mà cờ `docker run -p` chấp nhận đều hoạt động, bao gồm cả dải cổng (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` là phương thức tiện lợi có kiểu rõ ràng cho trường hợp ánh xạ đơn lẻ phổ biến.

Cú pháp rút gọn đối tượng thuần không có phương thức tương đương — `$.docker({ image: 'nginx', ports: [...] })` có chấp nhận `ports` ở mức kiểu (`DockerEphemeralOptions`) nhưng phương thức của engine không bao giờ chuyển tiếp nó tới `docker run`. Hãy dùng trình dựng tạm thời cho mọi thiết lập vượt ra ngoài `image`/`volumes`/`workdir`/`user`.

## Tạo và quản lý mạng {#creating-and-managing-networks}

```typescript
const network = $.docker().network('app-network');

await network.create({
  driver: 'bridge',        // 'bridge' | 'host' | 'overlay' | 'macvlan' | 'none'
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1',
  ipRange: '172.20.1.0/24',
  attachable: true,
  internal: false,
  labels: { app: 'myapp' },
});

await network.connect('my-app', { alias: ['app', 'web'] });  // note: `alias`, singular field, array value
await network.connect('my-app', { ip: '172.20.0.5' });
await network.disconnect('my-app');
await network.disconnect('my-app', true);  // force

console.log(await network.inspect());      // raw `docker network inspect` JSON
console.log(await network.exists());
await network.remove();
```

Adapter ở tầng thấp hơn cũng có các thao tác tạo/xóa/liệt kê tương tự, nhưng không có `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` có tính lũy đẳng (idempotent) — nó kiểm tra `listNetworks()` trước và trả về êm đẹp nếu tên mạng đã tồn tại, đồng thời cũng bỏ qua lỗi "already exists" từ chính daemon nếu có lỗi lọt qua do tranh chấp đồng thời (race condition).

## Kết nối container đang có vào một mạng khác {#connecting-an-existing-container-to-another-network}

Một container tạm thời hoặc bền vững chỉ tham gia vào (các) mạng được chỉ định tại thời điểm `docker run` (hoặc không tham gia mạng nào ngoài cầu nối mặc định, đối với `docker exec` trên một container đang chạy sẵn). Để thêm một container đang chạy vào một mạng khác sau đó, hãy dùng `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Kiểm tra trạng thái mạng của container {#inspecting-a-containers-network-state}

`.info()` trên cả hai trình dựng vòng đời đều trả về `ip` (địa chỉ của mạng mặc định) và `networks` (tên của mọi mạng mà container đang tham gia):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Chủ đề liên quan {#related-topics}

- [Tổng quan Docker](./overview.md) - Kiến thức cơ bản về Docker
- [Vòng đời Container](./container-lifecycle.md) - Quản lý container
- [Tích hợp Compose](./compose-integration.md) - Kết nối mạng đa container
- [Quản lý Volume](./volume-management.md) - Lưu trữ dữ liệu bền vững
