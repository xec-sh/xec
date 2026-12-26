---
title: "completion"
description: "In kịch bản tự động hoàn thành cho shell"
slug: "/vi/docs/commands/built-in/completion"
locale: "vi"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Tự động hoàn thành bằng phím Tab, bao gồm cả những tên gọi chỉ dự án của bạn mới biết.

## Cú pháp {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## Mô tả {#description}

Danh sách tĩnh các lệnh con là phần dễ làm của tính năng tự động hoàn thành nhưng lại ít hữu ích hơn — ai cũng có thể nhớ mười hai cái tên đó chỉ sau một tuần. Thứ mà người vận hành thực sự không thể nhớ nổi là tên máy chủ trong `xec on hosts.<tab>`, vốn nằm trong tệp cấu hình, thay đổi mỗi khi họ chỉnh sửa, và không một kịch bản sinh sẵn nào có thể chứa hết được.

Vì vậy, kịch bản được tạo ra rất gọn nhẹ: mỗi lần nhấn Tab, nó sẽ gọi `xec completion --complete` để lấy các gợi ý. Cách làm này tốn một tiến trình cho mỗi lần hoàn thành, đó là sự đánh đổi mà mọi CLI hiện đại đều chấp nhận — một danh sách được đóng cứng ngay lúc cài đặt sẽ trở nên lỗi thời ngay lần đầu tiên bạn thêm một máy chủ mới.

## Cài đặt {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## Những gì được tự động hoàn thành {#what-it-completes}

| Sau | Gợi ý |
|---|---|
| `xec ` | tên các lệnh |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | các đích đã cấu hình, và `local` |
| `xec run ` | các tác vụ đã cấu hình |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

Khi ở ngoài một dự án, hoặc khi cấu hình không thể phân tích cú pháp, tính năng hoàn thành sẽ không hiển thị gì thay vì báo lỗi: nhấn Tab mà in ra một dấu vết ngăn xếp ngay trên dòng lệnh còn tệ hơn nhiều so với việc nhấn Tab mà không có phản hồi.

## Lệnh liên quan {#related-commands}

- [config](config.md) - Nơi cung cấp tên các đích và tác vụ được tự động hoàn thành
