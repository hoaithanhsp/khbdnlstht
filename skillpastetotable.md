---
name: skill-paste-to-table
description: Ghi lại quy trình sinh nội dung năng lực và chèn vào đúng mục d) Tổ chức thực hiện hoặc đúng ô bảng trong tài liệu DOCX có nội dung tương ứng.
metadata:
  short-description: Insert competence activities into lesson-plan procedures and tables
---

# Quy trình sinh nội dung và chèn vào bảng trong DOCX

Use this workflow whenever an app generates competence-related additions for a lesson plan. It applies to NLS, AI, GDHN, NLNN, and equivalent competence options.

## Quy tắc công thức Toán học

- Đây là yêu cầu ưu tiên cao nhất: mọi biểu thức Toán học phải được nhận dạng thành LaTeX và bọc trong dấu $...$.
- Áp dụng cho công thức giữa dòng và dòng chỉ chứa công thức; giữ nguyên vị trí trong câu.
- Dùng LaTeX chuẩn cho phân số, căn, lũy thừa, chỉ số, vectơ, góc, tập hợp, quan hệ, tổng, tích phân và giới hạn.
- Không dùng Unicode để thay thế nếu LaTeX biểu diễn được. Không chuyển sang MathML, OMML, Equation hoặc ảnh nếu có thể biểu diễn bằng LaTeX.
- Không tự động chuyển LaTeX sang Unicode trong bước xuất DOCX; nội dung cần giữ dạng văn bản LaTeX bọc trong $...$.

## Required outcome

- Prefer inserting generated activities inside the existing d) Tổ chức thực hiện of an existing activity.
- If that activity is represented by a table, append content inside the matching right-hand cell; never create a second table and never send a successful activity to a document-end fallback.
- Keep each generated action aligned with the original teacher/student flow.
- Put the exact competence indicator immediately after the relevant teacher or student action, e.g. HS dùng GeoGebra kiểm tra dự đoán (5.2.NC1a).
- Preserve all PPCT-derived codes and wording. Do not invent, normalize, or remove codes during rendering/export.

## Marker contract

Use the activity number from the source heading. For two-level headings, encode 2.1 as 2_1.
- Plain procedure: ===NLS_HOẠT_ĐỘNG_X_TỔ_CHỨC=== or the equivalent option prefix.
- Table teacher row: ===NLS_HOẠT_ĐỘNG_X_CHUYỂN_GIAO===.
- Table student row: ===NLS_HOẠT_ĐỘNG_X_THỰC_HIỆN===.
- Close every block with ===END===.
Only emit table-row markers when the original activity has the corresponding labeled row. Do not target Báo cáo thảo luận or Đánh giá, nhận xét unless the user explicitly requests it.

## Xử lý marker Bước 1–4

- Nếu mục d) có các bước, không sinh một marker Tổ chức chung cho toàn bộ nội dung.
- Sinh marker theo từng bước: `HOẠT_ĐỘNG_X_BƯỚC_1`, `..._BƯỚC_2`, `..._BƯỚC_3`, `..._BƯỚC_4`.
- Mỗi marker phải mang phạm vi hoạt động riêng và chỉ tìm đoạn `Bước N` bên trong phạm vi đó.
- Chèn sau tiêu đề `Bước N` hoặc vào ô bảng chứa bước tương ứng; tuyệt đối không chèn trước `Bước 1`.
- Nội dung của Bước 1–4 phải bám đúng vai trò và hành động gốc của bước đó.

## Injection algorithm

1. Extract lesson DOCX text anchors using a correct <w:t> regex with ([\s\S]*?). Treat <w:tc> as a tag boundary so <w:tcPr>, <w:tcW>, and <w:tcBorders> are not counted as cells.
2. Resolve the activity heading first and define its scope up to the next top-level activity; activity 2.1 must not land in activity 2 or 3.
3. Within that scope, find a short label paragraph in the first cell of the row.
4. Find the next real <w:tc> in the same <w:tr> and insert before that cell closing </w:tc>. Handle nested tables with balanced tag matching.
5. Preserve original word/document.xml, MathType/OLE, media, and existing table structure; inject only new paragraphs.
6. If an exact table cell cannot be resolved, report the marker as approximate/fallback for diagnosis rather than silently claiming success.

- Khi có PPCT, chỉ sao chép NLS từ đúng hàng/cột tương ứng; nếu ô NLS trống thì không dùng khung tham chiếu để bù và không sinh hoạt động NLS thay thế.

## PPCT handling

For a DOCX PPCT, preserve row and column boundaries when extracting text, match the lesson name to the exact PPCT row, then copy the selected competence column verbatim. The objective block is the authoritative list; activity blocks may only reuse codes from that list.

## Validation

- Test a DOCX containing w:tcPr and at least two activities, including a two-level activity such as 2.1.
- Assert inserted content is inside the intended source cell and before its closing </w:tc>.
- Assert no marker appears in end-of-document fallback when its activity/table exists.
- Run the focused XML test, targeted TypeScript check, and production build.

---

# Quy trình dùng chung trong ứng dụng

## Mục tiêu

Tính năng sinh nội dung phải đưa phần bổ sung vào đúng hoạt động đã có trong giáo án. Ưu tiên mục d) Tổ chức thực hiện. Nếu giáo án dùng bảng biểu, nội dung phải nằm trong ô tương ứng với hoạt động của giáo viên hoặc học sinh.

## Nguồn dữ liệu và nội dung sinh ra

- Đọc giáo án DOCX gốc và xác định các hoạt động thật sự có trong tài liệu.
- Với PPCT DOCX, giữ ranh giới hàng và cột khi trích xuất để xác định đúng hàng bài học và đúng cột năng lực.
- Lập danh mục năng lực chuẩn từ PPCT trước khi phân bổ vào hoạt động.
- Không tự tạo mã năng lực mới khi PPCT đã cung cấp mã.
- Nội dung sinh ra phải bám sát nhiệm vụ, sản phẩm, thiết bị và vai trò giáo viên/học sinh của hoạt động gốc.

## Marker hoạt động

- Dùng marker mục tiêu cho phần I. Mục tiêu.
- Dùng marker hoạt động có số đúng theo tiêu đề gốc.
- Dùng marker Tổ chức cho giáo án không có bảng.
- Dùng marker Chuyển giao cho hàng giáo viên.
- Dùng marker Thực hiện cho hàng học sinh.
- Với hoạt động hai cấp, đổi 2.1 thành 2_1 trong marker.
- Mỗi khối phải kết thúc bằng ===END===.

## Định vị bảng DOCX

1. Đọc word/document.xml bên trong ZIP DOCX.
2. Trích xuất các đoạn văn w:p và nội dung w:t; regex phải đọc được mọi ký tự, không dùng mẫu làm mất dấu gạch chéo.
3. Khi nhận diện ô, chỉ coi thẻ mở w:tc là ô thật; không đếm nhầm w:tcPr, w:tcW hoặc w:tcBorders.
4. Tìm tiêu đề hoạt động ngoài bảng và giới hạn phạm vi đến trước hoạt động cấp cao kế tiếp.
5. Trong phạm vi đó, tìm nhãn ở ô đầu tiên của hàng như Chuyển giao, Giao nhiệm vụ, Thực hiện hoặc HS thực hiện.
6. Tìm ô w:tc tiếp theo trong cùng hàng w:tr.
7. Chèn XML mới ngay trước thẻ đóng w:tc của ô nội dung bên phải.
8. Nếu có bảng con, dùng cách đếm thẻ mở/đóng cân bằng.
9. Nếu không có bảng, chèn sau đúng đoạn d) Tổ chức thực hiện trong phạm vi hoạt động.
10. Nếu không tìm được vị trí chính xác, phải ghi marker vào danh sách approximate hoặc fallback để người phát triển xử lý tiếp.

## Chú thích chỉ số năng lực

- Mỗi hành động thể hiện năng lực phải có mã chỉ số ngay sau hành động.
- Mã áp dụng cho giáo viên hoặc học sinh tùy hàng được chèn.
- Không xóa mã khi chuyển Markdown sang Word XML.
- Không dùng mã tự tạo hoặc mã khác với danh mục PPCT.
- Mỗi dòng sinh ra nên bắt đầu bằng hành động cụ thể, không để nhãn bước rỗng.

## Bảo toàn tài liệu

- Chỉ sửa word/document.xml; giữ nguyên media, embedding, MathType/OLE, relationship và các file khác trong DOCX.
- Không serialize lại toàn bộ XML bằng DOMParser/Serializer.
- Escape nội dung trước khi đưa vào w:t.
- Dùng xml:space="preserve" để giữ khoảng trắng.
- Không tạo bảng mới khi bảng tương ứng đã tồn tại.

## Áp dụng cho mọi tùy chọn

Quy trình này dùng chung cho NLS, AI, GDHN, NLNN và các tùy chọn nâng cao khác. Các tùy chọn chỉ khác prefix, màu hiển thị, nguồn mã và nội dung chuyên môn; cách xác định hoạt động, phạm vi, hàng, ô và cách bảo toàn DOCX phải thống nhất.

## Kiểm tra

- Kiểm thử DOCX có w:tcPr để bảo đảm không bắt nhầm thẻ thuộc tính.
- Kiểm thử tối thiểu hai hoạt động và một hoạt động hai cấp.
- Xác nhận nội dung nằm trong đúng ô, trước thẻ đóng w:tc tương ứng.
- Xác nhận fallbackMarkers rỗng khi nhãn và bảng tồn tại.
- Xác nhận DOCX mở được và giữ nguyên bảng, hình ảnh, MathType/OLE.
- Chạy test XML, targeted TypeScript và production build.
- Mở trực quan DOCX kết quả để xác nhận nội dung nằm đúng ô.

Ngày ghi lại: 03/09/2026.

## Checklist bàn giao

- [ ] Nội dung bám đúng hoạt động thật trong giáo án.
- [ ] Nội dung nằm trong mục d) Tổ chức thực hiện.
- [ ] Nếu có bảng, nội dung nằm đúng ô giáo viên/học sinh.
- [ ] Mã chỉ số năng lực nằm ngay sau hành động tương ứng.
- [ ] Không tạo bảng mới và không có nội dung hợp lệ rơi xuống cuối tài liệu.
- [ ] DOCX mở được, giữ nguyên bảng, hình ảnh và MathType/OLE.
