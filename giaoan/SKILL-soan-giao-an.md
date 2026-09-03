trich 

---
name: long-ghep-nls-giao-an
description: Skill toàn diện hướng dẫn tạo mới và chỉnh sửa Kế hoạch bài dạy (Giáo án Toán THPT) theo Công văn 5512/BGDĐT-GDTrH và Phân phối chương trình (PPCT mới) theo Công văn 3456/BGDĐT-GDPT. Tích hợp công nghệ bảo tồn định dạng văn bản (Bảng biểu, Hình ảnh, Quy tắc sinh Công thức Toán LaTeX bọc trong $...$ hoặc $$...$$ theo prompt-pdf-to-word.txt), trích xuất tài liệu tham khảo hoặc tìm kiếm tự động, và lồng ghép mã chỉ số Năng lực số (NLS) & Trí tuệ nhân tạo (AI).
---
# 📘 SKILL CHUYÊN GIA SOẠN THẢO VÀ NÂNG CẤP GIÁO ÁN TOÁN THPT (CV 5512 & CV 3456)

## (Bảo Tồn Định Dạng, Quy Tắc Sinh Công Thức Toán LaTeX Chuẩn, Tự Động Trích Xuất & Lồng Ghép Năng Lực Số/AI)

---

## 🎯 MỤC TIÊU CỦA SKILL

Skill này cung cấp quy trình khép kín, chuẩn hóa và tự động hóa cao nhất cho 2 bài toán lớn trong giảng dạy Toán học THPT:

1. **TẠO MỚI GIÁO ÁN (Kế hoạch bài dạy - KHBD chuẩn 5512):**
   - Từ tài liệu tham khảo đầu vào (File `.docx`, `.pdf`, ảnh chụp) HOẶC tự động tìm kiếm thông tin SGK (Kết nối tri thức, Cánh diều, Chân trời sáng tạo) trên Internet.
   - Tự động trích xuất Yêu cầu cần đạt, nội dung kiến thức, quy tắc sinh công thức toán chuẩn LaTeX bọc trong `$ ... $` hoặc `$$ ... $$` (theo chuẩn `prompt-pdf-to-word.txt`), và lồng ghép chính xác các mã **Năng lực số (NLS)** và **Năng lực AI** từ Phân phối chương trình (PPCT theo CV 3456).
2. **SỬA / NÂNG CẤP GIÁO ÁN CỦ THEO PPCT MỚI:**
   - Đọc và phân tích file giáo án cũ (`.docx`).
   - **Bảo tồn 100% định dạng nguyên gốc**: Phông chữ, bảng biểu, khung viền, hình ảnh minh họa và công thức toán học (MathType OLE, OMML/Office Math, LaTeX).
   - Rà soát, rải bổ sung mã NLS và năng lực AI vào 3 vị trí bắt buộc: Mục tiêu bài học (Mục I), Tiến trình dạy học 4 hoạt động (Mục III), và Bảng Rubric kiểm tra đánh giá (Mục IV).

---

## 🏗️ TỔNG QUAN KIẾN TRÚC VÀ QUY TRÌNH HỆ THỐNG

```mermaid
graph TD
    A["ĐẦU VÀO: File Giáo án cũ / File tham khảo / Yêu cầu bài học"] --> B{"Loại Nhiệm Vụ?"}
  
    B -- "1. Tạo mới Giáo án" --> C["Trích xuất File / Tìm kiếm Web (SGK & PPCT)"]
    C --> D["Áp dụng Quy tắc LaTeX + Khung Giáo án 5512 + NLS & AI"]
  
    B -- "2. Sửa Giáo án cũ" --> E["Parse DOCX: Bảo tồn Bảng, Hình, MathType/OMML"]
    E --> F["Rà soát & Inject mã NLS/AI từ PPCT mới"]
  
    D --> G["Xuất File DOCX Chuẩn Định Dạng (Văn bản + Công thức Toán LaTeX + NLS)"]
    F --> G
```

---

## I. CĂN CỨ PHÁP LÝ VÀ CHUẨN ĐẦU RA (CV 5512 & CV 3456)

1. **Công văn 5512/BGDĐT-GDTrH (Cấu trúc KHBD 4 Hoạt động):**

   - **Hoạt động 1:** Mở đầu (Khởi động, giao nhiệm vụ).
   - **Hoạt động 2:** Hình thành kiến thức mới (Khám phá, rút ra định lý/công thức).
   - **Hoạt động 3:** Luyện tập (Giải bài tập củng cố, thao tác MTCT/GeoGebra).
   - **Hoạt động 4:** Vận dụng (Bài toán thực tế, dự án học tập, nghiên cứu với AI).
2. **Công văn 3456/BGDĐT-GDPT & CV 5512 (Lồng ghép Năng lực số & AI vào 3 Vị trí):**

   - **Vị trí 1: Mục tiêu bài học (Phần 1. Năng lực / Mục I):** Ghi rõ mã năng lực số học sinh cần hình thành sau bài học (Ví dụ: `Năng lực số: NLS 1.1.NC1a, NLS 5.3.NC1a` hoặc `[NC1.1.2], [NC1.5.2]`).
   - **Vị trí 2: Tiến trình dạy học (Phần 2. Hoạt động học / Mục III):** Tại từng hoạt động giao nhiệm vụ (Luyện tập, Vận dụng, Dự án...), BẮT BUỘC ghi chú mã chỉ số tương ứng BÊN CẠNH HÀNH ĐỘNG CỦA HỌC SINH (Ví dụ: `Học sinh tra cứu tài liệu trực tuyến (1.1.NC1a) và tạo slide thuyết trình nhóm (3.1.NC1a, 2.4.NC1a)`).
   - **Vị trí 3: Kiểm tra, đánh giá (Phần 3 / Mục IV):** Sử dụng mã chỉ số NLS để xây dựng ma trận câu hỏi, Rubric đánh giá sản phẩm học tập số hoặc dự án học tập của học sinh một cách lượng hóa.
   - **Tự động sinh các phần bổ sung phù hợp:** AI linh hoạt sinh thêm các khối `===NLS_RUBRIC_ĐÁNH_GIÁ===`, `===NLS_PHIẾU_HỌC_TẬP===`, `===NLS_KỊCH_BẢN_TRÒ_CHƠI===`, hoặc `===NLS_THÁCH_THỨC_AI===` tùy theo đặc thù bài học.
3. **Phân loại Nhóm Mã Năng Lực Số (NLS) Cốt Lõi:**

   - `1.x`: Khai thác, quản lý dữ liệu toán học (MTCT Casio, Excel, GeoGebra).
   - `2.x`: Giao tiếp và hợp tác số (Padlet, Google Drive, Canva, Quizizz).
   - `3.x`: Sáng tạo nội dung số (Thiết kế sơ đồ tư duy, vẽ hình 2D/3D).
   - `4.x`: An toàn và bảo mật thông tin số.
   - `5.x`: Giải quyết vấn đề toán học bằng công cụ số.
   - `6.x`: Năng lực ứng dụng Trí tuệ nhân tạo (AI & Prompt Engineering có phản biện).

---

## II. LƯU Ý BẮT BUỘC VỀ SINH CÔNG THỨC TOÁN HỌC (THEO CHUẨN PROMPT-PDF-TO-WORD)

Khi sinh giáo án mới hoặc chuyển đổi tài liệu Toán học sang file Word (`.docx`), **BẮT BUỘC** phải tuân thủ nghiêm ngặt các quy tắc xử lý công thức Toán sau:

### 1. Quy tắc Bọc Công Thức bằng LaTeX (`$...$` hoặc `$$...$$`)

- **Mọi biểu thức Toán học** (từ một biến số `x`, góc `\alpha`, đến phương trình phức tạp) đều phải được viết bằng mã **LaTeX chuẩn**.
- **Bọc công thức giữa đoạn văn (Inline):** Bọc trong một cặp dấu `$`, ví dụ: `$y = x^2 - 2x + 1$`, `$\tan\alpha = \frac{h-h_0}{d}$`.
- **Bọc công thức dòng riêng biệt (Block equation):** Bọc trong cặp dấu `$$`, ví dụ:
  $$
  h = d \cdot \tan\alpha + h_0
  $$

### 2. Tuyệt Đối KHÔNG Dùng Unicode Thay Thế Cho Mã LaTeX

- ❌ **KHÔNG VIẾT (Unicode/Text):** `x² + 2x + 1 = 0`, `a/b`, `√x`, `véc tơ AB`, `tam giác ABC`, `a // b`, `a |_ b`, `x ∈ [1; +∞)`.
- ✅ **BẮT BUỘC VIẾT (LaTeX):**
  - Phương trình/Số mũ: `$x^2 + 2x + 1 = 0$`
  - Phân số: `$\frac{a}{b}$` hoặc `$\frac{a+b}{c}$`
  - Căn thức: `$\sqrt{x^2+1}$`, `$\sqrt[n]{x}$`
  - Vectơ: `$\vec{u}$` hoặc `$\overrightarrow{AB}$`
  - Hình học & Góc: `$\triangle ABC$`, `$\widehat{ABC}$`, `$$\widehat{AOB} = \alpha$$`
  - Quan hệ hình học: `$a \parallel b$`, `$a \perp b$`
  - Tập hợp & Số thực: `$x \in [1; +\infty)$`, `$\mathbb{R}$`, `$x \notin A$`
  - Lượng giác & Giới hạn/Tích phân: `$\sin^2 x + \cos^2 x = 1$`, `$\lim_{x \to 0}$`, `$\int_a^b f(x)dx$`

### 3. Nguyên Tắc Giữ Nguyên Ký Hiệu & Không Tự Ý Chuyển Thành Ảnh

- **Không tự ý biến công thức chuẩn thành ảnh raster** nếu ký hiệu đó có thể biểu diễn bằng LaTeX.
- **Giữ nguyên từng dấu ngoặc, số mũ, chỉ số dưới (subscript/superscript):** `$a_1, a_2, \dots, a_n$`, `$x^{2n+1}$`.
- **Trong file Word (`.docx`):** Giữ nguyên chuỗi dạng text có bọc `$LaTeX$` để người dùng dễ dàng chuyển đổi sang đối tượng MathType/OMML tự động hoặc chỉnh sửa trực tiếp.

---

## III. NGUYÊN TẮC BẢO TỒN ĐỊNH DẠNG VĂN BẢN VÀ CÔNG THỨC TRONG FILE DOCX CỦ

| Dạng công thức            | Lưu trữ XML trong DOCX                                       | Chiến lược trích xuất & bảo tồn                                                                                       |
| :--------------------------- | :------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| **OMML** (Office Math) | Tag`<m:oMath>` trong `word/document.xml`                   | Trích xuất XML trực tiếp chuyển sang LaTeX`$ ... $` hoặc giữ nguyên đối tượng `oMath` trong `python-docx`. |
| **MathType** (OLE/WMF) | File`.wmf`/`.bin` trong `word/embeddings/`               | Sử dụng Mammoth chuyển WMF$\rightarrow$ PNG HOẶC chuyển đổi sang OMML/LaTeX trước khi chỉnh sửa.                |
| **LaTeX / Plain Text** | Dạng`$E = mc^2$` hoặc `$$h = d \cdot \tan\alpha + h_0$$` | Giữ nguyên cú pháp LaTeX chuẩn để renderer hiển thị.                                                                |

---

## IV. QUY TRÌNH TẠO MỚI GIÁO ÁN TOÁN THPT (NEW LESSON PLAN PIPELINE)

### 📌 TRƯỜNG HỢP A: Có Tài Liệu Tham Khảo Đầu Vào (DOCX, PDF, Ảnh)

1. **Bước 1 (Đọc & OCR trích xuất):**
   - Đọc file tham khảo `.docx`/`.pdf`. Trích xuất toàn bộ văn bản và công thức toán học về dạng LaTeX chuẩn bọc trong `$ ... $` hoặc `$$ ... $$`.
   - Giữ nguyên các hình ảnh, sơ đồ, đồ thị (crop thành file `.png` sắc nét).
2. **Bước 2 (Cấu trúc hóa 5512 + NLS):**
   - Xác định Yêu cầu cần đạt từ SGK/Tài liệu.
   - Nhận diện các mã NLS trong PPCT (Cột 7 Phụ lục 3).
3. **Bước 3 (Biên soạn chi tiết):**
   - Biên soạn Mục I (Mục tiêu: Kiến thức, Năng lực Toán, Năng lực số `1.1.NC1a`, `6.1.NC1a`..., Phẩm chất).
   - Thiết bị dạy học (Mục II: MTCT Casio fx-580/880, GeoGebra, AI Prompts).
   - Tiến trình dạy học 4 Hoạt động (Mục III: Khởi động, Khám phá, Luyện tập, Vận dụng) - **Mỗi hoạt động phải có ký hiệu mã NLS gắn kèm hành động học sinh và công thức chuẩn LaTeX**.
   - Mục IV: Rubric đánh giá NLS 3 mức độ (Chưa đạt, Đạt, Tốt).
4. **Bước 4 (Xuất file DOCX):**
   - Sinh file `.docx` trình bày đẹp mắt, phông chữ Times New Roman 13pt, căn lề chuẩn, công thức toán hiển thị sắc nét.

---

### 📌 TRƯỜNG HỢP B: KHÔNG Có Tài Liệu Tham Khảo (Tự Động Tìm Kiếm Web)

1. **Thực hiện Tìm kiếm Web (Web Research):**
   - Tìm Yêu cầu cần đạt của bài học theo Chương trình GDPT 2018 Toán 11.
   - Tra cứu nội dung lý thuyết cốt lõi, các dạng bài tập SGK Kết nối tri thức/Cánh diều/Chân trời sáng tạo.
   - Tra cứu bảng mã NLS tương ứng trong Phụ lục PPCT 2026-2027.
2. **Tiến hành tổng hợp và biên soạn:**
   - Áp dụng đầy đủ quy tắc công thức LaTeX bọc `$ ... $` / `$$ ... $$` và cấu trúc 4 Hoạt động CV 5512 lồng ghép NLS.

---

## V. QUY TRÌNH SỬA / NÂNG CẤP GIÁO ÁN CỦ THEO PPCT MỚI (EDITING PIPELINE)

1. **Bước 1:** Đọc file DOCX cũ. Tìm vị trí Mục I.1.b (Năng lực) và Mục III (Tiến trình dạy học).
2. **Bước 2:** Inject Mã NLS & AI vào Mục I.1.b, Tiến trình 4 Hoạt động và Rubric Đánh giá.
3. **Bước 3:** Chuẩn hóa các công thức toán thô/unicode về mã LaTeX bọc `$ ... $` hoặc `$$ ... $$`.
4. **Bước 4:** Ghi lại File DOCX (Bảo tồn 100% định dạng phông chữ, bảng biểu, hình ảnh).

---

## VI. MẪU KẾ HOẠCH BÀI DẠY CHUẨN 5512 HỢP NHẤT TOÀN DIỆN

### **BÀI: HÀM SỐ MŨ VÀ HÀM SỐ LÔGARIT (Thời lượng: 3 tiết)**

#### **I. MỤC TIÊU**

1. **Kiến thức:**
   - Nhận biết khái niệm, tính chất và đồ thị của hàm số mũ $y = a^x$ và hàm số lôgarit $y = \log_a x$ ($a > 0, a \neq 1$).
   - Vận dụng tính chất hàm số mũ, lôgarit để giải các bài toán thực tế (lãi suất ngân hàng, tăng trưởng dân số, độ pH).
2. **Năng lực:**
   - **Năng lực Toán học:** Tư duy và luận lý toán học, Mô hình hóa toán học, Giải quyết vấn đề toán học.
   - **Năng lực số (NLS) & AI:**
     - `1.1.NC1a`: Sử dụng thành thạo máy tính cầm tay (Casio fx-580VN X / fx-880BTG) để lập bảng giá trị, tính lũy thừa và lôgarit.
     - `1.1.NC1b`: Sử dụng phần mềm GeoGebra/Desmos khảo sát đồ thị, tìm giao điểm và nhận xét sự biến thiên của hàm số mũ và lôgarit.
     - `6.1.NC1a` & `6.3.NC1a`: Sử dụng công cụ AI (ChatGPT/Gemini) để tra cứu bài toán thực tế về mô hình tăng trưởng, phân tích và phản biện kết quả của AI.
3. **Phẩm chất:** Chăm chỉ, trung thực, có trách nhiệm trong làm việc nhóm và sử dụng công nghệ.

#### **II. TIẾN TRÌNH DẠY HỌC (TRÍCH ĐOẠN HOẠT ĐỘNG KHÁM PHÁ & VẬN DỤNG)**

- **Khám phá:** HS khảo sát đồ thị hàm số $y = 2^x$ và $y = \log_2 x$ trên phần mềm GeoGebra `(NLS: 1.1.NC1b)`.
- **Luyện tập:** HS sử dụng máy tính cầm tay Casio bấm tính giá trị biểu thức $A = \log_2(8) + \sqrt{16}$ và giải phương trình $2^{x+1} = 8$ `(NLS: 1.1.NC1a)`.
- **Vận dụng:** HS nhập câu lệnh Prompt tra cứu mô hình độ pH:
  $$
  \text{pH} = -\log_{10}[\text{H}^+]`
  và phân tích sai số trên AI `(NLS: 6.3.NC1a)`.
  $$

---

*Tài liệu Skill được biên soạn chuẩn hóa cho Chuyển đổi số Giáo dục THPT, đáp ứng trọn vẹn Công văn 5512/BGDĐT-GDTrH và Phân phối chương trình 3456/BGDĐT-GDPT.*
