---
title: "Hướng dẫn tích hợp GitLab CI"
description: "Tái sử dụng tác vụ kiểm chứng Xec đã khóa phiên bản và tách biệt quyền truy cập production trong một job GitLab riêng."
slug: "/vi/docs/recipes/integration/gitlab-ci"
locale: "vi"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Hướng dẫn tích hợp GitLab CI {#gitlab-ci-integration-recipe}

## Tham chiếu triển khai {#implementation-reference}

[Lệnh run](../../commands/built-in/run.md) dùng để thực thi task của dự án.
Đối với các phụ thuộc tường minh giữa các thao tác trong một job, hãy sử dụng
[Pipeline API](../../ops/pipeline.md).

## Tổng quan {#overview}

Khai báo [task ci dùng chung](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
trong `.xec/config.yaml`. Ví dụ này sử dụng npm. Hãy commit
[cấu hình registry của dự án](../../introduction/installation.md#project-installation),
`package.json` với phiên bản CLI chính xác và `package-lock.json`. GitLab
cung cấp runner, job artifact, biến được bảo vệ (protected variables) và bộ lập lịch.

## Cấu hình GitLab CI cơ bản {#basic-gitlab-ci-configuration}

### Pipeline đơn giản với Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Hãy ghim digest của runner image được chọn để đảm bảo đầu vào CI bất biến. Kiểm chứng các thay đổi workflow bằng [các công cụ cấu hình CI của GitLab](https://docs.gitlab.com/ci/yaml/).

## Cấu hình Pipeline nâng cao {#advanced-pipeline-configuration}

### Triển khai đa môi trường {#multi-environment-deployment}

Ví dụ dưới đây giả định có một lệnh dự án được bảo vệ tên là `activate`.
Chỉ đăng ký lệnh này khi một bên tạo artifact có thể cung cấp bản phát hành đã được phê duyệt
cùng mã digest của nó. Task kiểm chứng ở trên chỉ chạy các bài kiểm thử và không tạo bản phát hành.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

Lệnh phải từ chối nếu thiếu bằng chứng phát hành và phải kiểm chứng artifact
trước khi kích hoạt. Hãy cấu hình thông tin xác thực được bảo vệ và môi trường triển khai
trước khi bật job này. Resource group đảm bảo các job chạy tuần tự trong phạm vi dự án.

## Cấu hình GitLab Runner {#gitlab-runner-configuration}

### Thiết lập Docker Executor {#docker-executor-setup}

Chọn một image runner Node 24 được duy trì thường xuyên kèm sẵn các công cụ mà job yêu cầu. Một image Node không mặc định bao gồm Docker, kubectl, Helm hay các CLI đám mây. Hãy cung cấp chúng thông qua image đã được kiểm duyệt của runner thay vì cài đặt các công cụ biến đổi liên tục bên trong từng script.

### Kubernetes Executor {#kubernetes-executor}

Runner quản lý danh tính pod và giới hạn tài nguyên của nó. Chỉ cấp cho job quyền truy cập vào đúng namespace mà việc triển khai yêu cầu. Không gắn (mount) Docker socket máy chủ không giới hạn hay kubeconfig quyền cluster-admin chỉ để chạy Xec.

## Quản lý Secret {#secret-management}

### Sử dụng biến GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Sử dụng biến dạng protected, masked hoặc file cho thông tin xác thực tùy trường hợp; không in giá trị của chúng hoặc xuất toàn bộ biến môi trường của tiến trình ra log.

### Tích hợp Vault {#vault-integration}

Sử dụng tích hợp external-secret đã được cấu hình sẵn của runner để tạo ra một thông tin xác thực có giới hạn. Xec tiêu thụ tệp hoặc biến môi trường kết quả đó. Việc trao đổi token, audience và chính sách tin cậy thuộc về phần tích hợp đó; một script không được tự ý tạo ra luồng đọc Vault không xác thực.

## Giám sát và Thông báo {#monitoring-and-notifications}

### Thông báo trạng thái Pipeline {#pipeline-status-notifications}

Ưu tiên sử dụng tích hợp thông báo có sẵn của nhà cung cấp. Một webhook tùy chỉnh phải kiểm tra phản hồi trả về và giữ URL bên ngoài các bản log:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Chạy bước này trong pha hoàn tất (finalization) của nhà cung cấp; không để một thông báo gửi thành công che lấp lỗi gốc của job.

## Chiến lược bộ nhớ đệm {#caching-strategies}

### Cấu hình bộ nhớ đệm hiệu quả {#efficient-caching-configuration}

Lưu cache các gói tải về của trình quản lý gói theo khóa lockfile như ở trên. Giữ thông tin xác thực và trạng thái triển khai có thể thay đổi nằm ngoài bộ nhớ đệm. Một bộ nhớ đệm được khôi phục không thay thế cho bước cài đặt từ lockfile hay bước kiểm chứng artifact.

## Tối ưu hóa hiệu năng {#performance-optimization}

### Thực thi Job song song {#parallel-job-execution}

Sử dụng các job GitLab cho các phân mảnh kiểm thử hoặc OS/runtime độc lập, và dùng `Pipeline` dùng chung của Xec cho các bước bên trong một job. Tránh nhân rộng cả hai cấp độ chạy song song vượt quá năng lực của runner.

## Tính năng đặc thù của GitLab {#gitlab-specific-features}

### Merge Request Pipelines {#merge-request-pipelines}

Chạy bước kiểm chứng trên các merge request mà không làm lộ thông tin xác thực production. Một merge request pipeline không phải là quyền cho phép triển khai mã nguồn của nó lên môi trường được bảo vệ.

### Dynamic Child Pipelines {#dynamic-child-pipelines}

Chỉ tạo cấu hình pipeline con từ dữ liệu repository đã được kiểm duyệt và kiểm chứng nó bằng trình phân tích của GitLab. Giữ việc thực thi task Xec nằm trong điểm vào script tường minh của job con; không thực thi một cấu hình tùy ý như mã JavaScript.

## Cấu hình Xec cho GitLab {#xec-configuration-for-gitlab}

Sau khi cài đặt bằng `npm ci`, hãy xem trước chính task đó từ thư mục gốc của dự án.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Giữ danh sách các bước kiểm tra bên trong task. Job GitLab sẽ định nghĩa thời điểm task chạy và
ai được phép sử dụng kết quả của nó.

## Đặc điểm hiệu năng {#performance-characteristics}

### Hiệu năng Pipeline {#pipeline-performance}

Đo riêng thời gian cài đặt, build, test và phát hành. Tái sử dụng artifact đã được chấp nhận sau khi kiểm chứng thay vì build lại trong quá trình xuất bản.

### Thực thi Job {#job-execution}

Thiết lập thời hạn job ở phía nhà cung cấp và thời gian chờ cho thao tác dựa trên thời gian thực tế đã đo đạc. Quá trình hủy bỏ phải chờ dọn dẹp xong các tiến trình thuộc quyền sở hữu trước khi một job khác tái sử dụng cùng bản cài đặt đó.

## Khắc phục sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

Thiếu CLI cho thấy quá trình cài đặt từ lockfile chưa hoàn tất. Lỗi phân giải target cho thấy thiếu cấu hình dự án. Lỗi xác thực đám mây thuộc về hợp đồng thông tin xác thực của job. Hãy chẩn đoán đúng lớp gặp lỗi thay vì thử chạy lại toàn bộ quá trình triển khai.

## Hướng dẫn liên quan {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Triển khai ứng dụng Node.js](../deployment/node-app-deploy.md)

## Xem thêm {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [Cấu hình](../../configuration/overview.md)
