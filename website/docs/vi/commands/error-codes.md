---
title: "Mã lỗi"
description: "Các mã dùng để nhận diện một sự cố thất bại"
slug: "/vi/docs/commands/error-codes"
locale: "vi"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# Mã lỗi {#error-codes}

Mọi lỗi thất bại đều mang theo một `code`. Đây là phần mà một script hay agent
nên dùng để đối chiếu: thông báo lỗi được viết cho con người và có thể được
diễn đạt lại; còn mã lỗi là một cam kết ổn định.

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

Tài liệu lỗi được xuất ra **stderr**, còn stdout luôn trống khi xảy ra lỗi,
nhờ đó bên gọi chuyển hướng stdout vào tệp sẽ không bao giờ bị lẫn một nửa
thông tin chẩn đoán vào trong đó.

## Vì sao dùng từ ngữ thay vì con số {#why-words-and-not-numbers}

`XE0417` sẽ buộc bạn phải mở trang này ở một cửa sổ khác mới hiểu được ý nghĩa.
`CONNECTION_FAILED` thì không. Mã lỗi được đọc thường xuyên hơn rất nhiều so với
tra cứu, và việc đổi các mã dễ đọc thành con số sẽ làm hỏng mọi bộ đối chiếu đã
viết dựa trên chúng mà chẳng mang lại lợi ích gì.

Các mã lỗi hệ thống — `ENOENT`, `EACCES`, `ECONNREFUSED`, `ETIMEDOUT` — được
truyền thẳng nguyên vẹn thay vì dịch lại. Chúng vốn dĩ đã là một vốn từ vựng
chung mà mọi người vận hành và mọi ngôn ngữ đều hiểu.

## Danh sách các mã lỗi {#the-codes}

| Mã lỗi | Ý nghĩa |
|---|---|
| `USER_ERROR` | Lệnh được yêu cầu làm điều không thể; thông báo lỗi đã nói lên toàn bộ sự việc. |
| `VALIDATION_ERROR` | Một tùy chọn hoặc tham số không đúng định dạng mà lệnh chấp nhận. |
| `CONFIG_ERROR` | Cấu hình dự án bị thiếu, không đọc được hoặc mô tả điều không khả thi. |
| `RESOURCE_NOT_FOUND` | Target, task hoặc tệp được chỉ định không tồn tại. |
| `COMMAND_FAILED` | Lệnh đã chạy trên target và thoát với mã khác không. |
| `TIMEOUT_ERROR` | Lệnh vẫn đang chạy khi hết thời gian chờ. |
| `MAX_BUFFER_EXCEEDED` | Lệnh tạo ra lượng đầu ra vượt quá giới hạn bộ đệm; hãy truyền luồng thay thế. |
| `OPERATION_FAILED` | Một thao tác do chính công cụ này thực hiện — như sao chép, truyền tệp — đã không hoàn tất. |
| `CONNECTION_FAILED` | Không thể kết nối đến target, hoặc kết nối bị từ chối. |
| `ADAPTER_ERROR` | Adapter dành cho loại target này không thể thực hiện yêu cầu. |
| `DOCKER_ERROR` | Docker từ chối thao tác, hoặc không thể liên lạc với daemon. |
| `KUBERNETES_ERROR` | Cụm Kubernetes từ chối thao tác, hoặc kubectl không thể liên lạc với cụm. |
| `NETWORK_ERROR` | Một thao tác mạng thất bại vì lý do mà adapter không phân loại được. |
| `CONTEXT_ERROR` | Target chỉ định một cluster context hoặc kubeconfig không tồn tại. |
| `TASK_ERROR` | Một task đã cấu hình bị lỗi, hoặc được định nghĩa theo cách không thể chạy. |
| `RECIPE_ERROR` | Một recipe bị lỗi, hoặc được định nghĩa theo cách không thể chạy. |
| `MODULE_ERROR` | Không thể nạp một script hoặc module. |
| `FILESYSTEM_ERROR` | Một thao tác tệp thất bại vì lý do không có mã lỗi cụ thể hơn. |
| `SECRET_NOT_FOUND` | Không có secret nào được lưu dưới tên đó. |
| `GET_ERROR` | Secret có tồn tại nhưng không thể đọc từ kho lưu trữ. |
| `SET_ERROR` | Không thể ghi secret vào kho lưu trữ. |
| `DELETE_ERROR` | Không thể xóa secret khỏi kho lưu trữ. |
| `LIST_ERROR` | Không thể liệt kê kho lưu trữ. |
| `DECRYPTION_FAILED` | Đã tìm thấy bản ghi nhưng không thể giải mã; cụm mật khẩu hoặc máy thực thi khác với lúc mã hóa. |
| `STORAGE_ACCESS_ERROR` | Không thể đọc hoặc ghi thư mục kho lưu trữ secret. |
| `GIT_OPERATION_FAILED` | Trình cung cấp secret qua git không thể hoàn tất thao tác git. |
| `TEAM_MEMBER_NOT_FOUND` | Không có thành viên nhóm nào được đăng ký dưới tên đó. |
| `UNKNOWN_ERROR` | Lỗi không thể nhận diện; chỉ có thông báo lỗi và, khi dùng --verbose, ngăn xếp lời gọi. |
## Mã thoát {#exit-codes}

Mã lỗi cho biết *điều gì* đã thất bại; trạng thái thoát chỉ cho biết có lỗi
xảy ra hay không. Chúng được tách riêng có chủ đích — shell có thể phản ứng
theo trạng thái thoát, còn chương trình có thể xử lý theo mã lỗi.

- `0`: thành công.
- Mã thoát khác không hợp lệ của lệnh con sẽ được bảo toàn khi thao tác phơi
  bày lỗi đó, bao gồm cả thực thi `on`/`in` trên một target đơn lẻ.
- Các lỗi Ops định kiểu ánh xạ sang `2`–`9`; các lỗi hệ thống tệp ánh xạ sang `10`–`13`.
- `130` / `143`: hủy bởi `SIGINT` / `SIGTERM` sau khi dọn dẹp.
- `1`: lỗi không được phân loại khác.

Xem [bảng ánh xạ đầy đủ](cli-reference.md#exit-codes). Định danh lỗi và mã thoát
tiến trình là hai hợp đồng tách biệt; ví dụ, `KUBERNETES_ERROR` tự bản thân nó
không phải là một trạng thái số.

## Thêm mã lỗi mới {#adding-a-code}

Mỗi mã lỗi là một cam kết, vì vậy danh sách này được ghim chặt: `error-codes.test.ts`
sẽ thất bại nếu một mã bị xóa, nếu hai mã mô tả cùng một ý nghĩa, hoặc nếu mã
nguồn phát ra một mã chưa được mô tả trong danh mục. Một mã mà bên gọi có thể
nhìn thấy là một mã mà họ có thể dùng để đối chiếu.
