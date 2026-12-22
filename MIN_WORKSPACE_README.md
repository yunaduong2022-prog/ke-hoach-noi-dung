# MIN Workspace V2.1.2 — tích hợp

- `index.html`: giao diện mới, 6 phân hệ. `legacy.html`: nguyên văn trang cũ, dùng cùng khóa localStorage `tgb-v2` trên cùng origin (giao thức + hostname + port). Không đổi dữ liệu cũ.
- Trước khi merge, mở trang cũ trên địa chỉ website đang dùng và xuất JSON bằng **Xuất dữ liệu**. Nếu đã nhập dữ liệu trong bản preview V2.1.2, xuất JSON bằng **Sao lưu** từ bản đó.
- Sau khi triển khai, mở đúng địa chỉ website cũ trên cùng trình duyệt. Nếu có dữ liệu Workspace preview, nhập bản sao lưu Workspace trước (nhập này thay dữ liệu Workspace hiện tại). Sau đó dùng **Chuyển dữ liệu cũ** hoặc **Nhập JSON cũ** để sao chép các việc, sự kiện, chủ đề, bài đăng và mục tiêu; không sửa bản gốc. Các mục đã chuyển không được thêm lần hai. Nếu việc cũ chưa có ngày, bản sao đặt vào hôm nay; dữ liệu gốc vẫn còn nguyên. Mục tiêu được sao chép dưới dạng tiến độ phần trăm tại thời điểm chuyển, không đồng bộ với task cũ. Các trường gốc được lưu trong `legacySource` và `legacySnapshot`.
- Kênh đăng cũ, quota, webhook và quan hệ chi tiết vẫn có đầy đủ tại **Kế hoạch cũ**. Chỉ tiêu 5 kênh mới độc lập với chỉ tiêu cũ; bài đăng cũ không tự tăng KPI mới. Hai bản không đồng bộ hai chiều.
- Dữ liệu chỉ lưu trên trình duyệt, không có đồng bộ đám mây/đăng nhập. Không nhập dữ liệu định danh khách hàng nhạy cảm. Không commit file sao lưu hoặc API key.
- GitHub Pages là trang tĩnh: AI Studio dùng Sao chép prompt → ChatGPT → dán kết quả → Lưu vào Content. API trực tiếp chỉ khả dụng trên bản local có backend và key; chưa triển khai backend trên GitHub.
- Kiểm thử logic: `node tests/validate.cjs`. Xem workflow **MIN Workspace V2.1.2 validation** trước khi merge. Không tự merge.
