# Bộ tài liệu hướng dẫn tích hợp 9 nội dung giáo dục vào kế hoạch bài dạy

Dành cho giáo viên **mọi môn học, cấp Tiểu học, THCS, THPT** (Chương trình GDPT 2018). Mỗi tài liệu có bản Markdown (đọc trực tiếp trên GitHub) và bản Word `.docx` trong thư mục `docx/` (in, gửi tổ chuyên môn, chỉnh sửa).

Nội dung được tổng hợp và mở rộng từ hồ sơ kiểm chứng văn bản ngày 11/12/2026 (đối chiếu văn bản cấp Quốc hội, Chính phủ, Bộ GDĐT). Đây là **tài liệu tham khảo nghiệp vụ**; khi Sở/Phòng GDĐT hoặc nhà trường có hướng dẫn riêng, ưu tiên hướng dẫn đó.

## Nên đọc theo thứ tự

| File | Nội dung | Dùng khi |
|---|---|---|
| [00-huong-dan-chung.md](00-huong-dan-chung.md) | Nguyên tắc, **ma trận mức độ theo cấp học**, quy trình 5 bước, vị trí ghi trong KHBD (CV 5512 và tiểu học), bảng kiểm, lỗi khi dùng công cụ sinh giáo án | Đọc đầu tiên |
| [01-nang-luc-so.md](01-nang-luc-so.md) | Năng lực số (TT 02/2025, CV 3456): bậc theo lớp, 24 năng lực thành phần | Mọi môn, mức A |
| [02-giao-duc-ai.md](02-giao-duc-ai.md) | Giáo dục AI (QĐ 2422, CV 5588) | Bài có hoạt động dùng/kiểm chứng AI |
| [03-giao-duc-hoa-nhap.md](03-giao-duc-hoa-nhap.md) | HS khuyết tật học hòa nhập (TT 03/2018) | Chỉ khi lớp có HS hòa nhập + KHGDCN |
| [04-giao-duc-quoc-phong-an-ninh.md](04-giao-duc-quoc-phong-an-ninh.md) | GDQPAN (Luật 30/2013, TT 08/2024, TT 46/2020) | Tiểu học, THCS theo địa chỉ; THPT là môn riêng |
| [05-bien-doi-khi-hau-pctt.md](05-bien-doi-khi-hau-pctt.md) | Biến đổi khí hậu – phòng, chống thiên tai | Bài có số liệu/tình huống liên quan |
| [06-ly-tuong-dao-duc-loi-song.md](06-ly-tuong-dao-duc-loi-song.md) | Lý tưởng cách mạng, đạo đức, lối sống (QĐ 2546, QĐ 4736) | GDKTPL/GDCD, Ngữ văn, HĐTN-HN |
| [07-an-toan-mang.md](07-an-toan-mang.md) | An toàn mạng toàn diện (CV 6206), 8 chủ đề | Tin học nòng cốt; môn khác khi liên quan |
| [08-tu-tuong-ho-chi-minh.md](08-tu-tuong-ho-chi-minh.md) | Học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh (QĐ 2995), 5 mạch | Bài có địa chỉ tự nhiên |
| [09-liem-chinh-tiet-kiem.md](09-liem-chinh-tiet-kiem.md) | Liêm chính, PCTN, tiêu cực; tiết kiệm, chống lãng phí (QĐ 2907), 3 mạch | Bài có địa chỉ tự nhiên |
| [10-vi-du-khbd-mau-3-cap.md](10-vi-du-khbd-mau-3-cap.md) | 3 trích đoạn KHBD mẫu (Toán 3, Ngữ văn 7, Toán 11) có bảng lựa chọn nội dung | Tham khảo khi soạn |
| [nguon-van-ban.md](nguon-van-ban.md) | Đường dẫn văn bản gốc, nguồn chính thống | Tra cứu căn cứ |

## Tóm tắt một dòng

Năng lực số tích hợp **thường xuyên theo địa chỉ**; năm nội dung (AI, BĐKH–PCTT, an toàn mạng, Hồ Chí Minh, liêm chính – tiết kiệm) **chỉ ở bài có địa chỉ tự nhiên, tối đa 1–2 nội dung/bài**; HS khuyết tật **chỉ khi lớp có HS hòa nhập**; GDQPAN và QĐ 2546 **gắn với cấp/môn cụ thể**, không áp cho mọi giáo án.

## Tạo lại bản Word

```bash
python -X utf8 build_docx.py
```

Script đọc các file `.md` trong thư mục này và xuất `docx/*.docx` (Times New Roman 13, khổ A4).
