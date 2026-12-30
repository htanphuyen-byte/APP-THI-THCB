# 💻 Ứng Dụng Web Luyện Thi Trắc Nghiệm Tin Học

Ứng dụng web học và luyện thi trắc nghiệm Tin học với **3 nhóm đề tách biệt rõ ràng**, **26 bộ đề cố định** và **408 câu hỏi duy nhất** có giải thích lý thuyết chi tiết ngay khi chọn đáp án.

---

## 📚 3 Nhóm Đề Thi

### 1. 📘 Đề Lý Thuyết Nâng Cao (`ltnc` — 60 câu duy nhất • 4 đề)
Trích xuất từ thư mục `lythuyet_update` (`ketquade1`, `ketquade2`, `ketquade3` — các đề Excel 2010, PowerPoint 2010, MS Project 2010, Word 2010). Toàn bộ đáp án đã được kiểm tra và chuẩn hóa lại theo kiến thức chuẩn Microsoft Office/Project 2010 kèm giải thích chi tiết:
- **Đề Lý Thuyết Nâng Cao 01** (`ketquade1` · mã `DethiNC070626C1607`): 40 câu nguyên bản
- **Đề Lý Thuyết Nâng Cao 02** (`ketquade2` · mã `DethiNC070626C2608`): 40 câu nguyên bản
- **Đề Lý Thuyết Nâng Cao 03** (`ketquade3` · mã `DethiNC070626C2608`): 40 câu nguyên bản
- **Đề Lý Thuyết Nâng Cao 04**: 60 câu tổng hợp đầy đủ **không trùng lặp**

### 2. 🚀 Đề Nâng Cao (`thnc` — 228 câu duy nhất • 12 đề)
Tổng hợp từ 4 đề thi gốc CNTT Nâng Cao (`NC07092025C2908.pdf`, `NC14092024C10914.pdf`, `NC22062024C1622.pdf`, `NC24122023C11224.pdf`) và đề cương ôn tập (`On_trac_nghiem_NC_sua.pdf`):
- **Đề Nâng Cao 01 → 04**: 4 đề thi gốc (40 câu/đề)
- **Đề Nâng Cao 05 → 06**: 2 đề cương ôn tập NC (Word & PowerPoint, Excel & MS Project)
- **Đề Nâng Cao 07 → 10**: 4 bộ chuyên đề (MS Excel NC, MS Project, MS PowerPoint NC, MS Word NC)
- **Đề Nâng Cao 11 → 12**: 2 đề thi thử tổng hợp CNTT Nâng Cao

### 3. 💻 Đề Thi THCB (`thcb` — 120 câu duy nhất • 10 đề)
Tổng hợp từ 3 ca thi gốc Tin Học Cơ Bản (`2512.Ca1.pdf`, `2512.Ca2.pdf`, `2512.Ca3.pdf`):
- **Đề Thi THCB 01 → 03**: 3 đề chuẩn gốc Ca 1, Ca 2, Ca 3 (40 câu/đề)
- **Đề Thi THCB 04 → 07**: 4 bộ đề tổng hợp toàn diện (40 câu/đề, phủ kín 120 câu gốc)
- **Đề Thi THCB 08**: Trọng tâm MS Word & Kiến thức máy tính - mạng
- **Đề Thi THCB 09**: Trọng tâm MS Excel & MS PowerPoint
- **Đề Thi THCB 10**: Thi thử tổng hợp chuẩn cấu trúc

---

## ✨ Tính năng nổi bật

- **Phân loại rõ ràng, tránh làm nhầm đề đã làm:**
  - Bộ lọc trạng thái ngay trên dashboard: **`Tất cả`** · **`Chưa làm`** · **`Đang làm dở`** · **`Đã làm rồi`**.
  - Tự động tách các đề thành 3 khu vực riêng biệt (**⏳ Đề Đang Làm Dở**, **🆕 Đề Chưa Làm**, **✅ Đề Đã Làm Rồi**), hiển thị rõ số lần làm, điểm cao nhất và nút **`Làm Lại Đề (Đã Làm)`** để không bị chọn nhầm đề mới.
- **Làm từng câu một:** Khóa nút chuyển câu cho đến khi chọn đáp án của câu hiện tại.
- **Giải thích lý thuyết ngay lập tức:** Khi chọn **Đúng** hay **Sai**, hệ thống tô màu kết quả và hiện khung giải thích chi tiết bản chất kiến thức.
- **Xáo câu & đảo đáp án:** Tự động xáo ngẫu nhiên thứ tự câu hỏi mỗi lần vào làm; hỗ trợ tùy chọn **"Đảo cả vị trí đáp án A/B/C/D"**.
- **Tự lưu & làm tiếp:** Tự động lưu tiến độ đang làm dở (`localStorage` và `data/user_progress.json` khi chạy qua server Node.js) để không mất bài khi tắt tab.
- **Ôn câu hay sai & Tra cứu 408 câu:** Tự động gom các câu làm sai vào mục **🔥 Câu Hay Sai** và hỗ trợ tìm kiếm/lọc nhanh theo nhóm đề, bộ đề hoặc mảng kiến thức.
- **Phím tắt tiện lợi:** Nhấn `A, B, C, D` (hoặc `1, 2, 3, 4`) để chọn đáp án; `Enter` / `Space` / `→` để qua câu tiếp theo; `←` để xem lại câu trước.

---

## 🚀 Cách khởi chạy Local

### Cách 1: Nhấn đúp chuột (Nhanh nhất)
- Nhấn đúp vào tệp **`KHOI_CHAY_WEB.bat`**.
- Trình duyệt sẽ tự động mở: **http://localhost:3000**

### Cách 2: Dùng Terminal trong VS Code
```bash
npm start
```
*(Hoặc `node server.js`)*

### Cách 3: Nhấn `F5` trong VS Code
- Dự án đã có sẵn cấu hình `.vscode/launch.json`.
