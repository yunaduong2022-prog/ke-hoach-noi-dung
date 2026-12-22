# MIN Workspace V2.1.2 — tích hợp

- `index.html`: giao diện mới, 6 phân hệ. `legacy.html`: nguyên văn trang cũ, dùng cùng khóa localStorage `tgb-v2` trên cùng origin (giao thức + hostname + port). Không đổi dữ liệu cũ.
- Trước khi merge, mở trang cũ trên địa chỉ website đang dùng và xuất JSON bằng **Xuất dữ liệu**. Nếu đã nhập dữ liệu trong bản preview V2.1.2, xuất JSON bằng **Sao lưu** từ bản đó.
- Sau khi triển khai, mở đúng địa chỉ website cũ trên cùng trình duyệt. Nếu có dữ liệu Workspace preview, nhập bản sao lưu Workspace trước (nhập này thay dữ liệu Workspace hiện tại). Sau đó dùng **Chuyển dữ liệu cũ** hoặc **Nhập JSON cũ** để sao chép các việc, sự kiện, chủ đề, bài đăng và mục tiêu; không sửa bản gốc. Các mục đã chuyển không được thêm lần hai. Nếu việc cũ chưa có ngày, bản sao đặt vào hôm nay; dữ liệu gốc vẫn còn nguyên. Mục tiêu được sao chép dưới dạng tiến độ phần trăm tại thời điểm chuyển, không đồng bộ với task cũ. Các trường gốc được lưu trong `legacySource` và `legacySnapshot`.
- Kênh đăng cũ, quota, webhook và quan hệ chi tiết vẫn có đầy đủ tại **Kế hoạch cũ**. Chỉ tiêu 5 kênh mới độc lập với chỉ tiêu cũ; bài đăng cũ không tự tăng KPI mới. Hai bản không đồng bộ hai chiều.
- Dữ liệu chỉ lưu trên trình duyệt, không có đồng bộ đám mây/đăng nhập. Không nhập dữ liệu định danh khách hàng nhạy cảm. Không commit file sao lưu hoặc API key.
- GitHub Pages là trang tĩnh; V2.2 hỗ trợ API qua Worker riêng. Có thể dùng Sao chép prompt → ChatGPT → dán kết quả → Lưu vào Content khi chưa cấu hình Worker.
- Kiểm thử logic: `node tests/validate.cjs`. Xem workflow **MIN Workspace V2.1.2 validation** trước khi merge. Không tự merge.

## V2.2 — AI Content Studio
Giữ nguyên dữ liệu V2.1.2, trang legacy và sáu phân hệ. Địa chỉ AI Worker lưu riêng trên trình duyệt; mã truy cập chỉ trong bộ nhớ, không lưu JSON hay localStorage. Nút tạo/tinh chỉnh nội dung gọi API thật khi đã cấu hình. Có thể dùng cách sao chép prompt như trước.

Backend `ai-worker/worker.mjs` chạy riêng trên Cloudflare Workers, không chạy trên GitHub Pages. Cấu hình mặc định: chỉ origin `https://yunaduong2022-prog.github.io`, model `gpt-6.2-sol` (đổi `OPENAI_MODEL` nếu tài khoản không có quyền), tối đa 4500 output tokens, rate limit xấp xỉ 5 yêu cầu/phút mỗi vị trí Cloudflare. Rate limit không phải giới hạn chi phí tuyệt đối. Không có đăng nhập CRM, đồng bộ cloud hoặc xác minh dữ liệu thị trường. Không gửi thông tin nhạy cảm khách hàng.

Cài đặt backend lần đầu: cần tài khoản Cloudflare, Node.js 22 và OpenAI API key của project có thanh toán. Dùng script Deploy AI riêng hoặc tự chạy trong `ai-worker`: `npx wrangler@4 login`, `npx wrangler@4 deploy`, `npx wrangler@4 secret put OPENAI_API_KEY`, `npx wrangler@4 secret put WORKSPACE_TOKEN` (mã ngẫu nhiên 32 byte, 64 ký tự hex). Không commit secret. Chỉ mở AI Studio trên website chính, nhập URL Worker và mã truy cập, bấm Lưu & kiểm tra kết nối. Kiểm tra kết nối không gọi model; sau đó thử tạo bài ngắn để kiểm tra quyền/billing thực tế. Mã cần nhập lại sau tải trang. Không chia sẻ mã hoặc chụp màn hình có mã. API tính phí riêng với ChatGPT Plus; theo dõi usage và budget alert trong project. Đổi token trên Worker nếu lộ. Không tự deploy khi merge GitHub.

Kiểm thử: `node tests/validate.cjs` và `node tests/validate-ai.mjs`. Các bài kiểm tra Worker dùng API giả lập, không phát sinh chi phí.
