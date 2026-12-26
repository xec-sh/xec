---
sidebar_position: 2
sidebar_label: "Xec là gì?"
title: "Xec là gì?"
description: "Bộ công cụ TypeScript cho thực thi lệnh, CLI dự án và quy trình vận hành"
slug: "/vi/docs/introduction/what-is-xec"
locale: "vi"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# Xec là gì? {#what-is-xec}

Xec là bộ công cụ TypeScript dành cho các công việc xoay quanh một ứng dụng: kịch bản tự động, lệnh
dự án, giao diện dòng lệnh, điều phối quy trình và phát hành. Thư viện Core của nó
thực thi lệnh cục bộ, qua SSH, trong container Docker và trong pod Kubernetes
thông qua một API thống nhất.

## Bài toán mà Xec giải quyết {#the-problem-xec-solves}

Một quy trình vận hành thường bắt đầu từ vài câu lệnh đơn lẻ. Theo thời gian, nó có thêm
tham số, nhiều đích thực thi, phân tích đầu ra, các bước kiểm tra và khôi phục. Việc duy trì
riêng lẻ các đoạn shell, SSH client và cấu hình CI khiến hành vi hệ thống
khó rà soát và tái sử dụng.

Xec cho phép quy trình đó nằm ngay trong mã nguồn thông thường và cung cấp cho nó một giao diện
dự án công khai. Cùng một hàm có thể phục vụ cả thao tác dòng lệnh lẫn bên gọi
tự động, với đích thực thi và kết quả tường minh thay vì một quy trình chỉ dành riêng cho agent.

## Sử dụng đúng mức dự án cần {#the-xec-solution}

| Tầng | Trách nhiệm |
| --- | --- |
| Thư viện Core | Khởi tạo và thực thi lệnh; trả về đầu ra và thông tin lỗi. |
| Kịch bản CLI | Chạy tự động hóa TypeScript mà không cần bước biên dịch kịch bản riêng. |
| Cấu hình/tác vụ | Đặt tên cho các môi trường và hành động dự án lặp lại được. |
| Lệnh động (Dynamic commands) | Cung cấp tham số, tài liệu trợ giúp và các điểm quyết định cho người vận hành. |
| Ops | Kết hợp pipeline, quy trình làm việc, thao tác triển khai và phát hành. |
| Kit | Cung cấp giao diện terminal nhất quán. |

Một kho mã nguồn chỉ chạy cục bộ vẫn hưởng lợi từ giao diện tác vụ và kịch bản TypeScript của Xec.
Việc có nhiều đích từ xa không phải là điều kiện bắt buộc. Ngược lại, một
ứng dụng có thể dùng Core mà không cần áp dụng hệ thống cấu hình hay CLI của Xec.

## Những gì API dùng chung đảm bảo — và những gì không {#core-concepts}

Template lệnh gắn thẻ (tagged command templates) tự động thoát ký tự đặc biệt cho các giá trị nội suy phù hợp với shell đã chọn.
Kết quả thực thi cung cấp mã thoát và đầu ra thu thập được. Các bộ điều hợp đích giữ
việc thực thi cục bộ, SSH, Docker và Kubernetes sau một giao diện chung.

Đích thực thi vẫn quyết định các công cụ sẵn có, cú pháp shell, đường dẫn và quyền
truy cập. Hệ thống kiểu không tự động cấp quyền thay đổi hạ tầng. Chỉ riêng mã thoát không
chứng minh được ứng dụng đã sẵn sàng hoặc có thể khôi phục. Các chuỗi shell nạp
từ YAML là văn bản thực thi được tin cậy, không phải API tagged-template.

## Vị trí của các công cụ khác {#when-should-you-use-xec}

Dùng Xec để điều phối các công cụ vốn đã nắm giữ trạng thái: công cụ build package
cho đồ thị build, hệ thống cấp phát cho hạ tầng mong muốn, và trình quản lý
dịch vụ như Omnitron cho các tiến trình chạy dài hạn. Trình chạy tác vụ của Xec
không phải là trình lập lịch phân tán bền vững hay trình giám sát tiến trình ứng dụng.

[Hướng dẫn chọn trường hợp sử dụng](./when-to-use.md) giải thích tầng nào phù hợp với từng kịch bản.
[Hướng dẫn bắt đầu nhanh](./quick-start.md) khởi đầu bằng một kịch bản cục bộ và cấu hình tác vụ đầy đủ,
mà không giả định phải có hạ tầng sản xuất.

## Xem thêm {#see-also}

- [Bắt đầu nhanh](./quick-start.md).
- [Khái niệm cốt lõi](./core-concepts.md).
- [Hệ sinh thái package](./ecosystem.md).
- [Thiết kế quy trình làm việc dự án](../guides/automation/workflow-design.md).
