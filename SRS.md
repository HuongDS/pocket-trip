\# SRS Tóm Tắt — PocketTrip



\## 1. Mục tiêu sản phẩm

Web app cá nhân chuẩn \*\*Mobile-First PWA\*\*, giao diện tối giản nền sáng, chạy nhanh/mượt trên điện thoại và dễ deploy để quản lý chuyến đi, địa điểm, chi phí và ngân sách còn lại.



\## 2. Các chức năng chính

\* \*\*Chuyến đi \& Ngân sách:\*\* Tạo chuyến đi (điểm đến, thời gian, tổng ngân sách, tiền tệ gốc/ngoại tệ, tỷ giá); tự tính \*\*Đã chi\*\*, \*\*Số dư còn lại\*\* và \*\*Hạn mức trung bình/ngày\*\* cho các ngày còn lại.

\* \*\*Lịch trình theo ngày:\*\* Xem và quản lý hoạt động theo từng ngày (`Ngày 1`, `Ngày 2`,...), thêm/sửa/xóa, đánh dấu hoàn thành, ghi chú giờ check-in/mã đặt chỗ.

\* \*\*Khách sạn \& Quán ăn:\*\* Lưu danh sách địa điểm (`Khách sạn`, `Quán ăn`, `Cà phê`, `Tham quan`), trạng thái (`Dự phòng` / `Đã đặt` / `Đã ghé`), ghi chú/giá ước tính và \*\*mở nhanh Google Maps\*\* để chỉ đường.

\* \*\*Sổ chi tiêu \& Số dư:\*\* Nút nhập nhanh (`+`) để ghi khoản chi dưới 5 giây, tự quy đổi tỷ giá nếu có, trừ trực tiếp vào số dư còn lại, xem cơ cấu chi tiêu và lọc/sửa/xóa giao dịch.

\* \*\*Ngoại tuyến \& Sao lưu:\*\* Dùng được khi mất mạng/sóng yếu và hỗ trợ xuất dữ liệu (`JSON` / `CSV`).



\## 3. Yêu cầu kỹ thuật \& Trải nghiệm cốt lõi

\* Tối ưu thao tác một tay trên màn hình điện thoại (`360px–430px`), thanh điều hướng dưới đáy, form nhập dùng bottom sheet/drawer, số tiền căn thẳng hàng (`tabular-nums`).

\* Phản hồi giao diện tức thì (`Optimistic UI`), cài được ra màn hình chính (PWA) và triển khai dễ dàng (như Vercel).

