# Danh Sách Công Việc Triển Khai — PocketTrip (`TASKS.md`)

Tài liệu này liệt kê lộ trình và các đầu việc chi tiết để hoàn thiện dự án **PocketTrip** (Mobile-First PWA) theo đúng đặc tả trong `SRS.md`, `AGENT.md` và `SKILL.md`.

---

## Giai đoạn 1: Khởi tạo Dự án & Kiến trúc Nền tảng (Scaffold & Architecture)
- [x] **T1.1 — Khởi tạo bộ khung Next.js:** Khởi tạo dự án `Next.js` (App Router) + `TypeScript` + `Tailwind CSS`, cấu hình ESLint và đường dẫn alias (`@/*`).
- [x] **T1.2 — Tích hợp UI System (`shadcn/ui` & Icons):** Cài đặt `lucide-react` và các component cốt lõi từ `shadcn/ui` (Drawer/Bottom Sheet, Dialog, Tabs, Badge, Progress, Button, Input, Select, Toast/Sonner).
- [x] **T1.3 — Thiết lập Design Tokens & Mobile-First Viewport:**
  - Cấu hình giao diện **Light Mode** cố định (nền sáng tối giản, độ tương phản cao).
  - Thiết lập khung hiển thị chuẩn điện thoại (`max-w-[430px] mx-auto min-h-dvh`) được căn giữa gọn gàng khi mở trên màn hình máy tính.
  - Cấu hình utility cho `tabular-nums`, `safe-area-inset-bottom`, và kích thước vùng chạm tối thiểu `>= 44x44px`.

---

## Giai đoạn 2: Mô hình Dữ liệu & Tầng Lưu trữ Ngoại tuyến (Data Layer & Offline State)
- [x] **T2.1 — Định nghĩa TypeScript Interfaces (`types/pockettrip.ts`):**
  - `Trip`: `id`, `title`, `destination`, `startDate`, `endDate`, `baseCurrency` (mặc định `VND`), `localCurrency`, `exchangeRate`, `totalBudget`, `createdAt`.
  - `ItineraryItem`: `id`, `tripId`, `dayNumber`, `date`, `startTime`, `title`, `placeId?`, `notes?`, `isDone`, `order`.
  - `PlaceItem`: `id`, `tripId`, `name`, `category` (`hotel` | `food` | `cafe` | `spot`), `status` (`planned` | `booked` | `visited`), `area?`, `mapsUrl?`, `estimatedCost?`, `bookingCode?`, `notes?`.
  - `ExpenseItem`: `id`, `tripId`, `amount`, `currency`, `amountInBase`, `category` (`food` | `hotel` | `transport` | `ticket` | `shopping` | `other`), `date`, `dayNumber?`, `note?`, `createdAt`.
- [x] **T2.2 — Xây dựng Local-First Store & Persistence:**
  - Thiết lập quản lý state kết hợp lưu trữ cục bộ bền vững (`localStorage` / `IndexedDB`) với phản hồi tức thì (**Optimistic UI**).
  - Tạo dữ liệu mẫu (Seed Data chuyến đi Đà Lạt) giúp trải nghiệm và kiểm thử ngay khi mở app lần đầu.
- [x] **T2.3 — Bộ hàm Tiện ích Tính toán & Định dạng (`lib/format.ts`, `lib/budget.ts`):**
  - Mặc định hệ thống dùng `VND` (không quy đổi ngoại tệ, không tính hạn mức gợi ý/ngày).
  - Hàm tính **Tổng đã chi (Total Spent)** và **Số dư còn lại (Remaining Balance)**.
  - Hàm format tiền tệ (`VND`) và thời gian chuẩn `tabular-nums`.

---

## Giai đoạn 3: Khung Giao diện Mobile-First (App Shell & Navigation)
- [x] **T3.1 — Top Header & Trip Switcher:**
  - Hiển thị tên chuyến đi hiện tại, điểm đến, thời gian (không hiển thị trạng thái mạng).
  - Cho phép chuyển đổi nhanh giữa các chuyến đi hoặc mở form tạo chuyến đi mới.
- [x] **T3.2 — Bottom Navigation Bar & Nút Quick Add (`+`):**
  - Thanh điều hướng cố định dưới đáy (`Tổng quan`, `Lịch trình`, `Địa điểm`, `Chi tiêu`, `Cài đặt/Sao lưu`).
  - Nút **Quick Add (`+`)** nổi bật ở vị trí thuận ngón cái để mở Bottom Sheet ghi chi tiêu nhanh từ bất kỳ màn hình nào.

---

## Giai đoạn 4: Xây dựng 5 Phân hệ Chức năng Chính (`FR-01` → `FR-05`)

### 4.1. Chuyến đi & Ngân sách (`FR-01`)
- [x] **T4.1.1 — Thẻ Tổng quan Ngân sách (Budget Hero Card):**
  - Hiển thị rõ ràng **Số dư còn lại**, thanh tiến độ ngân sách, **Tổng đã chi / Tổng ngân sách** (chuẩn `VND`, `tabular-nums`).
  - Cảnh báo trực quan bằng màu sắc khi chi tiêu sắp chạm hoặc vượt ngân sách.
- [x] **T4.1.2 — Bottom Sheet Tạo / Chỉnh sửa Chuyến đi:**
  - Form nhập tên chuyến đi, điểm đến, ngày đi – ngày về, tổng ngân sách (`VND`), hỗ trợ chỉnh sửa và xóa chuyến đi.

### 4.2. Lịch trình theo ngày (`FR-02`)
- [x] **T4.2.1 — Thanh chọn Ngày ngang (Horizontal Day Pills):**
  - Tự động sinh danh sách ngày (`Ngày 1`, `Ngày 2`,...) từ `startDate` đến `endDate` để chuyển đổi mượt bằng 1 chạm.
- [x] **T4.2.2 — Timeline Hoạt động trong ngày:**
  - Hiển thị danh sách hoạt động theo thứ tự thời gian (`startTime`), tiêu đề, địa điểm liên kết (`placeId`), ghi chú (giờ check-in, mã đặt chỗ).
  - Nút tick hoàn thành (`isDone`) và nút mở Google Maps nhanh nếu hoạt động có gắn địa điểm.
- [x] **T4.2.3 — Bottom Sheet Thêm / Sửa / Xóa & Sắp xếp Hoạt động:**
  - Thao tác thêm mới, chỉnh sửa, xóa và đổi thứ tự hoạt động trong ngày.

### 4.3. Danh sách Khách sạn, Quán ăn & Điểm đến (`FR-03`)
- [x] **T4.3.1 — Bộ lọc Danh mục & Trạng thái:**
  - Lọc nhanh theo loại hình (`Tất cả`, `Khách sạn`, `Quán ăn`, `Cà phê`, `Tham quan`) và trạng thái (`Dự phòng`, `Đã đặt`, `Đã ghé`).
- [x] **T4.3.2 — Thẻ Địa điểm (Place Card) & Nút 1-Chạm Google Maps:**
  - Hiển thị tên, khu vực (`area`), chi phí ước tính (`estimatedCost`), mã đặt chỗ (`bookingCode`), ghi chú và badge trạng thái.
  - Nút **Mở Google Maps** (`mapsUrl` hoặc tự tạo link tìm kiếm Google Maps theo tên + khu vực) chỉ với 1 chạm.
- [x] **T4.3.3 — Bottom Sheet Thêm / Sửa / Xóa Địa điểm & Đổi nhanh trạng thái:**
  - Cho phép cập nhật trạng thái `Dự phòng` → `Đã đặt` → `Đã ghé` ngay trên thẻ hoặc qua Bottom Sheet.

### 4.4. Sổ chi tiêu nhanh & Số dư (`FR-04`)
- [x] **T4.4.1 — Luồng Nhập Chi tiêu Dưới 5 Giây (Quick Expense Bottom Sheet):**
  - Tự động focus ô nhập số tiền với bàn phím số (`inputMode="decimal"`).
  - Lưới chọn nhanh 6 danh mục trực quan (`Ăn uống`, `Khách sạn`, `Di chuyển`, `Vé / Tham quan`, `Mua sắm`, `Khác`), chọn ngày chi tiêu + ô ghi chú ngắn.
- [x] **T4.4.2 — Thống kê Cơ cấu Chi tiêu (Category Breakdown):**
  - Hiển thị tỷ trọng và tổng tiền đã chi theo từng danh mục (`tabular-nums`).
- [x] **T4.4.3 — Lịch sử Giao dịch & Bộ lọc:**
  - Danh sách các khoản chi có hỗ trợ lọc theo danh mục, kèm thao tác sửa/xóa giao dịch và cập nhật lại số dư tức thì.

### 4.5. Ngoại tuyến, PWA & Sao lưu Dữ liệu (`FR-05`)
- [x] **T4.5.1 — Cấu hình PWA & Offline Support:**
  - Tạo `manifest.json` (icons, theme color nền sáng, `display: standalone`) để cài đặt ra màn hình chính điện thoại.
  - Cấu hình Service Worker (`public/sw.js`) / App Shell caching để mở app và thao tác bình thường khi mất mạng.
- [x] **T4.5.2 — Xuất & Sao lưu Dữ liệu (`JSON` / `CSV`):**
  - Xuất toàn bộ dữ liệu chuyến đi ra file `.json` (để sao lưu/khôi phục) và xuất bảng chi tiêu/lịch trình ra file `.csv` (mở được bằng Excel/Google Sheets, hỗ trợ UTF-8 BOM cho tiếng Việt).
  - Hỗ trợ nhập lại (Import) file `.json` đã sao lưu.

---

## Giai đoạn 5: Kiểm thử, Tinh chỉnh UI/UX & Sẵn sàng Triển khai (Polish & QA)
- [x] **T5.1 — Kiểm tra Trạng thái Giao diện (UI States):** Đảm bảo đầy đủ Loading State, Empty State (khi chưa có lịch trình/địa điểm/chi tiêu) và hoạt động tốt khi Offline.
- [x] **T5.2 — Kiểm tra Quy chuẩn Mobile-First:**
  - Rà soát trên khung nhìn `360px–430px` (chuẩn `390x844`): không bị tràn ngang, bottom bar không che khuất nội dung cuối trang, tất cả số tiền/thời gian đều có `tabular-nums`, vùng bấm `>= 44x44px`.
- [x] **T5.3 — Kiểm tra Build & Deployment:**
  - Chạy `npm run build` và kiểm tra TypeScript không có lỗi, sẵn sàng deploy lên Vercel.
