---
title: "Công thức tích hợp Jenkins"
description: "Sử dụng cùng một tác vụ xác minh của Xec trong cả pipeline Jenkins dạng khai báo và dạng kịch bản."
slug: "/vi/docs/recipes/integration/jenkins"
locale: "vi"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Công thức tích hợp Jenkins {#jenkins-integration-recipe}

## Tham chiếu cài đặt {#implementation-reference}

`apps/xec/src/commands/run.ts` cài đặt điểm đầu vào của script; `packages/ops/src/pipeline/index.ts` cung cấp các bước và kết quả dùng chung.

## Tổng quan {#overview}

Jenkins chọn agent, thông tin xác thực và ranh giới job. Hãy sử dụng [tác vụ ci dùng chung](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) để nhà phát triển và Jenkins dùng chung một danh sách kiểm tra duy nhất. Chọn một trong hai kiểu pipeline bên dưới.

## Pipeline dạng khai báo {#declarative-pipeline}

### Pipeline Jenkins cơ bản {#basic-jenkins-pipeline}

Cấp phát một agent gắn nhãn `node24` có Node 24 và các công cụ cần thiết. Các ví dụ này sử dụng npm. Commit [thiết lập registry dự án](../../introduction/installation.md#project-installation), một phụ thuộc `@xec-sh/cli` đã được ghim phiên bản và tệp lockfile của npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Ví dụ này sử dụng các bước cho agent Unix. Hãy dùng bước `bat` hoặc `powershell` của Jenkins trên agent Windows. Xem [cú pháp pipeline Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) để biết các chỉ thị và plugin đã cài đặt.

## Pipeline nâng cao với Docker {#advanced-pipeline-with-docker}

### Pipeline Docker nhiều giai đoạn {#multi-stage-docker-pipeline}

Chỉ dùng một agent có khả năng chạy Docker đã được rà soát khi ứng dụng thực sự dựng hoặc triển khai các image. Giữ mã băm image và bước chấp nhận tạo phẩm trong script triển khai Xec của ứng dụng. Việc chạy Xec bên trong container không tự động cấp quyền truy cập an toàn vào Docker daemon của máy chủ.

## Pipeline dạng kịch bản {#scripted-pipeline}

### Tạo pipeline động {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Giới hạn các giai đoạn được chọn động trong phạm vi dữ liệu dự án đã được rà soát. Không dựng mã nguồn shell từ nội dung pull-request.

## Thư viện dùng chung Jenkins {#jenkins-shared-library}

### Thư viện Pipeline Xec {#xec-pipeline-library}

Giữ việc chọn agent và gắn thông tin xác thực trong thư viện dùng chung. Gọi `npx --no-install xec run ci` từ dự án đã checkout. Khi đó, việc thay đổi các bước kiểm tra chỉ cần một lần rà soát trong kho lưu trữ dự án.

## Pipeline Blue Ocean {#blue-ocean-pipeline}

### Cấu hình Pipeline trực quan {#visual-pipeline-configuration}

Đặt tên các giai đoạn Jenkins theo những ranh giới có ý nghĩa như cài đặt, xác minh và kích hoạt. Các sự kiện pipeline có cấu trúc của Xec mô tả các bước bên trong một giai đoạn. Trình xem chỉ thay đổi cách hiển thị, không thay đổi hợp đồng thực thi.

## Cấu hình Jenkins dưới dạng mã {#jenkins-configuration-as-code}

### JCasC với các job Xec {#jcasc-with-xec-jobs}

Quản lý nhãn agent, thông tin xác thực và cấu hình job thông qua Jenkins Configuration as Code và các plugin job đã cài đặt. Xec không cung cấp lược đồ JCasC riêng. Hãy xác thực cấu hình với đúng phiên bản plugin trên controller đó.

## Quản lý thông tin xác thực {#credentials-management}

### Sử dụng thông tin xác thực Jenkins {#using-jenkins-credentials}

Trong một job được bảo vệ riêng biệt, chỉ gắn thông tin xác thực trong khi chạy [lệnh dự án](../../commands/custom/creating-commands.md) đã được phê duyệt. Ví dụ này giả định một lệnh `activate` do dự án định nghĩa giúp xác minh một bản phát hành staging đã được rà soát. Tuyệt đối không chạy job này trên một bản checkout chưa được tin cậy.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Lệnh đọc `process.env.DEPLOY_TOKEN` và phải giữ nó không xuất hiện trong nhật ký. Quyền triển khai vẫn thuộc về nhà cung cấp đã cấu hình.

## Giám sát hiệu năng {#performance-monitoring}

### Thu thập số liệu Pipeline {#pipeline-metrics-collection}

Ghi lại thời lượng và trạng thái thoát của giai đoạn xác minh. Khi job đã sử dụng một [Ops pipeline](../../ops/pipeline.md), kết quả chạy của nó cũng bao gồm `duration`, `status` và phân rã theo từng bước. Thu thập các số liệu này từ lần gọi ban đầu. Bảo toàn kết quả thất bại ngay cả khi việc tải số liệu lên thành công.

## Agent Jenkins với Xec {#jenkins-agents-with-xec}

### Cấu hình Docker Agent {#docker-agent-configuration}

Dựng image của agent từ một base Node 24 đã được rà soát và ghim mã băm (digest) của nó trong Jenkins. Cài đặt các phụ thuộc dự án bằng lockfile trong job. Giữ thông tin xác thực SSH, registry và đám mây bên ngoài image.

### Kubernetes Agent {#kubernetes-agent}

Plugin Kubernetes của Jenkins sở hữu pod agent. Service account của pod phải khớp với quyền truy cập bắt buộc của job, và các giới hạn tài nguyên của nó cần phản ánh mức đồng thời đã khai báo. Một agent Kubernetes không mặc nhiên là một target triển khai.

## Cấu hình Xec cho Jenkins {#xec-configuration-for-jenkins}

Trước khi thay đổi cấu hình agent, hãy tái lập job từ thư mục gốc kho lưu trữ trên cùng phiên bản Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Nếu thiếu `ci`, hãy kiểm tra khai báo tác vụ và thư mục làm việc.

## Đặc điểm hiệu năng {#performance-characteristics}

### Hiệu năng Pipeline {#pipeline-performance}

Đo lường riêng rẽ quá trình cài đặt gói, biên dịch, kiểm thử và truyền tải. Tái sử dụng các tạo phẩm đã xác minh và bộ nhớ đệm tải gói mà không lưu đệm thông tin xác thực hoặc trạng thái cài đặt có thể thay đổi.

### Mẹo tối ưu hóa {#optimization-tips}

Chạy song song các job xác minh độc lập trong phạm vi năng lực của agent. Tuần tự hóa các thao tác thay đổi trên cùng một bản cài đặt. Không chạy đồng thời cả ma trận Jenkins lẫn một worker pool không giới hạn bên trong trên cùng một máy.

## Khắc phục sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

Xác minh phiên bản Node của agent, quá trình cài đặt từ lockfile, thư mục gốc dự án và phạm vi thông tin xác thực của nhà cung cấp. Nếu một job bị gián đoạn, hãy chờ quá trình dọn dẹp do chính nó sở hữu hoàn tất và kiểm tra trạng thái đã ghi nhận của target trước khi khởi động lại một đợt triển khai.

## Công thức liên quan {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Triển khai Docker](../deployment/docker-deploy.md)

## Xem thêm {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Lệnh Run của CLI](../../commands/built-in/run.md)
