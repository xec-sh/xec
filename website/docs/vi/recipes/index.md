---
title: "Sổ tay công thức Xec"
description: "Các công thức thực tế và ví dụ ứng dụng cho những trường hợp sử dụng Xec phổ biến"
slug: "/vi/docs/recipes"
locale: "vi"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Sổ tay công thức Xec {#xec-recipes-cookbook}

Chào mừng đến với Sổ tay công thức Xec - bộ sưu tập các công thức dễ tùy biến cho những tác vụ tự động hóa phổ biến sử dụng hệ thống thực thi lệnh đa năng của Xec.

## 📚 Danh mục công thức {#-recipe-categories}

### 🚀 [Triển khai](deployment/node-app-deploy.md) {#-deployment}
Các chiến lược triển khai và tiêu chí nghiệm thu tường minh

- **[Triển khai ứng dụng Node.js](deployment/node-app-deploy.md)** - Triển khai ứng dụng Node.js với quy trình chuyển đổi được rà soát kỹ
- **[Triển khai trang tĩnh](deployment/static-site-deploy.md)** - Triển khai lên CDN, S3, Nginx và nhiều nền tảng khác
- **[Triển khai container Docker](deployment/docker-deploy.md)** - Điều phối và quản lý container
- **[Triển khai Kubernetes](deployment/k8s-deploy.md)** - Triển khai lên cụm Kubernetes với Helm

### 🔧 [Bảo trì](maintenance/backup-restore.md) {#-maintenance}
Bảo trì hệ thống và vận hành tin cậy

- **[Tổng hợp nhật ký](maintenance/log-aggregation.md)** - Kiểm tra các nguồn log và xác minh việc chuyển về hệ thống tập trung
- **[Sao lưu và khôi phục](maintenance/backup-restore.md)** - Các chiến lược sao lưu toàn diện
- **[Kiểm tra sức khỏe dịch vụ](maintenance/health-checks.md)** - Giám sát dịch vụ và cảnh báo
- **[Gia hạn chứng chỉ](maintenance/certificate-renewal.md)** - Quản lý chứng chỉ SSL/TLS

### 💻 [Phát triển](development/database-setup.md) {#-development}
Quy trình phát triển và thiết lập môi trường

- **[Thiết lập cơ sở dữ liệu](development/database-setup.md)** - Cấu hình cơ sở dữ liệu cục bộ
- **[Giả lập API](development/api-mocking.md)** - Máy chủ giả lập cho quá trình phát triển
- **[Tạo dữ liệu kiểm thử](development/test-data.md)** - Tạo các fixture kiểm thử tất định (deterministic)
- **[Quy trình Hot Reload](development/hot-reload.md)** - Phát triển trực tiếp với hot reload

### 🔌 [Tích hợp](integration/github-actions.md) {#-integration}
Tích hợp công cụ và dịch vụ bên thứ ba

- **[GitHub Actions](integration/github-actions.md)** - CI/CD với GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** - Pipeline GitLab CI/CD
- **[Jenkins](integration/jenkins.md)** - Tự động hóa với Jenkins
- **[Dịch vụ AWS](integration/aws-integration.md)** - Tích hợp dịch vụ AWS

## 🎯 Cách sử dụng sổ tay này {#-how-to-use-this-cookbook}

### Cấu trúc công thức {#recipe-structure}

Mỗi công thức đều tuân theo một cấu trúc nhất quán:

1. **Vấn đề** - Thách thức cần giải quyết
2. **Giải pháp** - Cách Xec giải quyết vấn đề
3. **Ví dụ nhanh** - Ví dụ tối giản có thể chạy ngay
4. **Công thức hoàn chỉnh** - Bản triển khai đầy đủ mọi chi tiết
5. **Ví dụ sử dụng** - Các mẫu sử dụng phổ biến
6. **Thực hành tốt nhất** - Các cách tiếp cận được khuyến nghị
7. **Xử lý sự cố** - Các vấn đề thường gặp và cách khắc phục
8. **Chủ đề liên quan** - Liên kết tới các công thức liên quan

### Xác minh mã nguồn {#code-verification}

Các ví dụ JavaScript và TypeScript đều được kiểm tra đối chiếu với kiểu công khai của Xec. Những lệnh dùng dịch vụ từ xa, cơ sở dữ liệu hoặc nhà cung cấp đám mây cũng đòi hỏi các công cụ được nêu tên, thông tin xác thực và kịch bản thuộc quyền sở hữu của ứng dụng. Kiểm tra kiểu không đồng nghĩa với bảo đảm cho việc triển khai hoặc khôi phục trên môi trường sản xuất: hãy chạy các bước nghiệm thu của từng công thức ngay trong môi trường đích.

### Bắt đầu {#getting-started}

1. **Chọn công thức** phù hợp với trường hợp sử dụng của bạn
2. **Sao chép cấu hình** vào `.xec/config.yaml` của bạn
3. **Điều chỉnh kịch bản** theo nhu cầu cụ thể của bạn
4. **Chạy các lệnh** như hướng dẫn trong phần ví dụ sử dụng

## 🔍 Tìm công thức phù hợp {#-finding-the-right-recipe}

### Theo trường hợp sử dụng {#by-use-case}

**Triển khai ứng dụng:**
- Ứng dụng web → [Triển khai Node.js](deployment/node-app-deploy.md)
- Trang web tĩnh → [Triển khai trang tĩnh](deployment/static-site-deploy.md)
- Ứng dụng đóng gói container → [Triển khai Docker](deployment/docker-deploy.md)
- Microservice → [Triển khai Kubernetes](deployment/k8s-deploy.md)

**Quản lý hạ tầng:**
- Quản lý nhật ký → [Tổng hợp nhật ký](maintenance/log-aggregation.md)
- Bảo vệ dữ liệu → [Sao lưu và khôi phục](maintenance/backup-restore.md)
- Giám sát → [Kiểm tra sức khỏe dịch vụ](maintenance/health-checks.md)
- Chứng chỉ SSL → [Gia hạn chứng chỉ](maintenance/certificate-renewal.md)

**Quy trình phát triển:**
- Phát triển cục bộ → [Hot Reload](development/hot-reload.md)
- Thiết lập cơ sở dữ liệu → [Thiết lập cơ sở dữ liệu](development/database-setup.md)
- Phát triển API → [Giả lập API](development/api-mocking.md)
- Kiểm thử → [Tạo dữ liệu kiểm thử](development/test-data.md)

**Tự động hóa CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Tích hợp Jenkins](integration/jenkins.md)
- AWS → [Tích hợp AWS](integration/aws-integration.md)

### Theo công nghệ {#by-technology}

**Công nghệ Container:**
- Docker → [Triển khai Docker](deployment/docker-deploy.md)
- Kubernetes → [Triển khai Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → Xem các công thức Triển khai Docker

**Nền tảng đám mây:**
- AWS → [Tích hợp AWS](integration/aws-integration.md), [Triển khai trang tĩnh](deployment/static-site-deploy.md)
- Google Cloud → Xem các công thức Kubernetes và Docker
- Azure → Có thể tùy biến từ các mẫu AWS

**Cơ sở dữ liệu:**
- PostgreSQL → [Sao lưu và khôi phục](maintenance/backup-restore.md)
- MySQL → [Thiết lập cơ sở dữ liệu](development/database-setup.md)
- MongoDB → [Thiết lập cơ sở dữ liệu](development/database-setup.md)
- Redis → [Thiết lập cơ sở dữ liệu](development/database-setup.md)

## 💡 Các mẫu phổ biến {#-common-patterns}

### Thực thi song song {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Xử lý lỗi {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Theo dõi tiến trình {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Tái sử dụng kết nối {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Đóng góp công thức {#-contributing-recipes}

Chúng tôi luôn hoan nghênh mọi đóng góp! Để thêm công thức mới:

1. **Tuân thủ cấu trúc** - Dùng các công thức hiện có làm mẫu
2. **Kiểm thử mã nguồn** - Đảm bảo mọi ví dụ đều hoạt động
3. **Viết tài liệu đầy đủ** - Bao gồm mọi chi tiết cần thiết
4. **Tham chiếu mã cài đặt** - Liên kết tới các tệp mã nguồn Xec thực tế
5. **Gửi PR** - Kèm theo mô tả rõ ràng về trường hợp sử dụng

## 🔗 Liên kết nhanh {#-quick-links}

- [Tài liệu Xec Core](../core/execution-engine/overview.md)
- [Tài liệu tham chiếu lệnh](../commands/overview.md)
- [Hướng dẫn cấu hình](../configuration/overview.md)
- [Khái niệm cốt lõi](../introduction/core-concepts.md)

## 📊 Thống kê công thức {#-recipe-statistics}

Sổ tay nhóm các công thức theo mảng triển khai, bảo trì, phát triển và tích hợp. Các ví dụ sử dụng các API thực thi, cấu hình và vòng đời dùng chung của Xec; các schema đặc thù của ứng dụng và chính sách dịch vụ vẫn là đầu vào tường minh.

## 🚦 Mức độ trưởng thành của công thức {#-recipe-maturity}

Hãy chọn tiêu chí nghiệm thu phù hợp với đích thực tế: tiến trình thoát thành công, container khỏe mạnh, endpoint HTTP truy cập được và dữ liệu ứng dụng hợp lệ là những bảo đảm tách biệt nhau. Tùy chỉnh và kiểm thử công thức đã chọn trước khi bật thay đổi tự động trên môi trường sản xuất. Giữ lại đường khôi phục phù hợp với dữ liệu và dịch vụ đang bị tác động.

## 🎓 Lộ trình học tập {#-learning-path}

### Cơ bản {#beginner}
1. Bắt đầu với [Hot Reload](development/hot-reload.md) cho phát triển cục bộ
2. Tìm hiểu [Triển khai trang tĩnh](deployment/static-site-deploy.md)
3. Khám phá tích hợp [GitHub Actions](integration/github-actions.md)

### Trung cấp {#intermediate}
1. Thành thạo [Triển khai Node.js](deployment/node-app-deploy.md)
2. Triển khai [Tổng hợp nhật ký](maintenance/log-aggregation.md)
3. Thiết lập [Sao lưu và khôi phục](maintenance/backup-restore.md)

### Nâng cao {#advanced}
1. Triển khai với [Docker](deployment/docker-deploy.md)
2. Điều phối với [Kubernetes](deployment/k8s-deploy.md)
3. Xây dựng các pipeline CI/CD hoàn chỉnh

## 🆘 Nhận trợ giúp {#-getting-help}

- **Tài liệu**: Kiểm tra tài liệu chi tiết của từng công thức
- **Ví dụ**: Xem các ví dụ hoàn chỉnh trong mỗi công thức
- **Xử lý sự cố**: Mỗi công thức đều có mục xử lý sự cố riêng
- **Hỗ trợ**: Mở một issue cho các vấn đề cụ thể liên quan đến công thức

---

*Sổ tay này liên tục được cập nhật với các công thức mới và cải tiến. Mọi công thức đều được kiểm thử theo phiên bản Xec hiện hành và tuân thủ yêu cầu độ chính xác cao đối với tài liệu.*
