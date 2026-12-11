import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { Subject } from '../types.ts';
import {
  INTEGRATED_CONTENT_DEFINITIONS,
  evaluateIntegrationSuitability,
  formatAdditionalIntegrationsForPrompt,
  getNLSProficiencyByGrade,
} from '../services/integratedContents.ts';
import {
  parseAllNLSSections,
  convertMarkdownToWordXml,
  getCleanResultForPreview,
} from '../services/sectionParser.ts';
import { injectAdditionsIntoDocx } from '../services/docxXmlInjection.ts';
import { formatAIContentForPrompt, formatGDHNContentForPrompt } from '../constants.ts';

// 1. Kiểm tra đủ 6 nội dung bổ sung (hoàn thiện bộ 9 nội dung tích hợp)
const ids = INTEGRATED_CONTENT_DEFINITIONS.map((d) => d.id);
assert.deepEqual(ids, ['atm', 'hcm', 'lcpctn', 'bdkh', 'gdqpan', 'ltcm']);

// 2. Kiểm tra bậc Năng lực số theo Phụ lục CV 3456/BGDĐT-GDPT (Lớp 10-12 đều là NC1)
assert.equal(getNLSProficiencyByGrade(1).code, 'CB1');
assert.equal(getNLSProficiencyByGrade(5).code, 'CB2');
assert.equal(getNLSProficiencyByGrade(6).code, 'TC1');
assert.equal(getNLSProficiencyByGrade(9).code, 'TC2');
assert.equal(getNLSProficiencyByGrade(10).code, 'NC1');
assert.equal(getNLSProficiencyByGrade(11).code, 'NC1');
assert.equal(getNLSProficiencyByGrade(12).code, 'NC1');

// 3. Kiểm tra ma trận mức độ tích hợp 3 cấp học (Mục III 00-huong-dan-chung.docx)
// 3a. GDQPAN: Tiểu học & THCS -> Mức B (TT 08/2024); THPT môn Toán -> Mức C; THPT môn GDQPAN -> Mức NC (TT 46/2020)
const gdqpanGrade5 = evaluateIntegrationSuitability('gdqpan', 5, Subject.TOAN);
assert.equal(gdqpanGrade5.level, 'B');
assert.ok(gdqpanGrade5.legalBasis.includes('08/2024/TT-BGDĐT'));

const gdqpanGrade8 = evaluateIntegrationSuitability('gdqpan', 8, Subject.VAN);
assert.equal(gdqpanGrade8.level, 'B');

const gdqpanMath11 = evaluateIntegrationSuitability('gdqpan', 11, Subject.TOAN);
assert.equal(gdqpanMath11.level, 'C');
assert.ok(gdqpanMath11.warning && gdqpanMath11.warning.includes('Điều 11'));

const gdqpanCore11 = evaluateIntegrationSuitability('gdqpan', 11, Subject.GDQPAN);
assert.equal(gdqpanCore11.level, 'NC');
assert.ok(gdqpanCore11.legalBasis.includes('46/2020/TT-BGDĐT'));

// 3b. Lý tưởng cách mạng, đạo đức, lối sống:
// THCS Ngữ văn/GDCD/HĐTN -> NC theo QĐ 4736/QĐ-BGDĐT; THPT Ngữ văn/GDKTPL/HĐTN -> NC theo QĐ 2546/QĐ-BGDĐT; Toán/Tiểu học -> Mức C
const ltcmVan7 = evaluateIntegrationSuitability('ltcm', 7, Subject.VAN);
assert.equal(ltcmVan7.level, 'NC');
assert.ok(ltcmVan7.legalBasis.includes('4736/QĐ-BGDĐT'));
assert.ok(!ltcmVan7.legalBasis.includes('2546'));

const ltcmVan11 = evaluateIntegrationSuitability('ltcm', 11, Subject.VAN);
assert.equal(ltcmVan11.level, 'NC');
assert.ok(ltcmVan11.legalBasis.includes('2546/QĐ-BGDĐT'));

const ltcmGdktpl10 = evaluateIntegrationSuitability('ltcm', 10, Subject.GDKTPL);
assert.equal(ltcmGdktpl10.level, 'NC');
assert.ok(ltcmGdktpl10.legalBasis.includes('2546/QĐ-BGDĐT'));

const ltcmMath10 = evaluateIntegrationSuitability('ltcm', 10, Subject.TOAN);
assert.equal(ltcmMath10.level, 'C');
assert.ok(ltcmMath10.warning && ltcmMath10.warning.includes('2546'));

const ltcmPrimary3 = evaluateIntegrationSuitability('ltcm', 3, Subject.DAO_DUC);
assert.equal(ltcmPrimary3.level, 'C');

// 3c. An toàn mạng (CV 6206): Tin học (& Công nghệ Tiểu học) -> NC; môn khác -> B
assert.equal(evaluateIntegrationSuitability('atm', 4, Subject.CONG_NGHE).level, 'NC');
assert.equal(evaluateIntegrationSuitability('atm', 10, Subject.TIN).level, 'NC');
assert.equal(evaluateIntegrationSuitability('atm', 10, Subject.TOAN).level, 'B');

// 3d. BĐKH-PCTT, Hồ Chí Minh (QĐ 2995), Liêm chính-PCTN-tiết kiệm (QĐ 2907) -> Mức B
assert.equal(evaluateIntegrationSuitability('bdkh', 11, Subject.TOAN).level, 'B');
assert.equal(evaluateIntegrationSuitability('hcm', 10, Subject.TOAN).level, 'B');
assert.equal(evaluateIntegrationSuitability('lcpctn', 11, Subject.TOAN).level, 'B');

// 4. Kiểm tra chuẩn hóa văn bản pháp lý trong prompt (chống các lỗi thường gặp Mục VII)
const aiPrompt = formatAIContentForPrompt(10, Subject.TOAN);
assert.ok(aiPrompt.includes('2422/QĐ-BGDĐT'));
assert.ok(aiPrompt.includes('5588/BGDĐT-GDPT'));
assert.ok(!aiPrompt.includes('Theo QĐ 3439/QĐ-BGDĐT'), 'Không được dẫn khung thí điểm QĐ 3439 làm căn cứ hiện hành');

const gdhnPrompt = formatGDHNContentForPrompt(11, Subject.TOAN, ['visual']);
assert.ok(gdhnPrompt.includes('03/2018/TT-BGDĐT'));
assert.ok(gdhnPrompt.includes('KHGDCN'));
assert.ok(gdhnPrompt.includes('không nêu chẩn đoán') || gdhnPrompt.includes('KHÔNG nêu tên riêng hay chẩn đoán'));

const extraPrompt = formatAdditionalIntegrationsForPrompt(
  { subject: Subject.TOAN, grade: 11, content: 'Bài: Cấp số nhân - Lãi kép' },
  {
    includeCyberSafety: true,
    cyberSafetyTopics: ['atm_1', 'atm_7'],
    includeHoChiMinh: true,
    hoChiMinhStrands: ['hcm_2'],
    includeIntegrity: true,
    integrityStrands: ['lcpctn_3'],
    includeClimateChange: true,
    includeNationalDefense: false,
    includeRevolutionaryIdeals: false,
  }
);

// Kiểm tra tên đầy đủ của QĐ 2995 & QĐ 2907, lưu ý mã ATM CV 6206, và không dẫn QĐ 3162 hết hiệu lực
assert.ok(extraPrompt.includes('học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh'));
assert.ok(extraPrompt.includes('2995/QĐ-BGDĐT'));
assert.ok(extraPrompt.includes('liêm chính, phòng, chống tham nhũng, tiêu cực và giáo dục tiết kiệm, chống lãng phí'));
assert.ok(extraPrompt.includes('2907/QĐ-BGDĐT'));
assert.ok(extraPrompt.includes('6206/BGDĐT-GDPT'));
assert.ok(extraPrompt.includes('không phải mã chính thức') || extraPrompt.includes('quy ước tập huấn'));
assert.ok(extraPrompt.includes('553/QĐ-TTg'));
assert.ok(extraPrompt.includes('2129/QĐ-TTg'));
assert.ok(!extraPrompt.includes('Theo QĐ 3162'), 'Không dùng QĐ 3162 đã hết giai đoạn 2021-2025 làm căn cứ');

// 5. Kiểm tra Parser & XML Injection cho toàn bộ prefix mới (vào đúng I.2 Năng lực, I.3 Phẩm chất, II. Thiết bị, III. Hoạt động)
const sampleAiOutput = `
===ATM_MỤC_TIÊU===
<cyan>- Giáo dục an toàn mạng (Chủ đề 1, CV 6206/BGDĐT-GDPT): HS kiểm chứng nguồn số liệu và nhận diện biểu đồ cắt trục gây hiểu nhầm.</cyan>
===END===

===BDKH_MỤC_TIÊU===
<teal>- Tích hợp BĐKH – PCTT (QĐ 553/QĐ-TTg & QĐ 2129/QĐ-TTg): HS phân tích bảng lượng mưa địa phương để xác định ngưỡng cảnh báo ngập.</teal>
===END===

===HCM_PHẨM_CHẤT===
<amber>- Học tập và làm theo Bác (Mạch 2: phương pháp làm việc khoa học — QĐ 2995/QĐ-BGDĐT): HS lập kế hoạch giải bài toán tối ưu có kiểm chứng trước khi kết luận.</amber>
===END===

===LCPCTN_PHẨM_CHẤT===
<indigo>- Giáo dục tiết kiệm, chống lãng phí (Mạch 3 — QĐ 2907/QĐ-BGDĐT): HS so sánh chi phí thực tế của khoản vay trả góp và gửi tiết kiệm, không vay tín dụng đen.</indigo>
===END===

===GDQPAN_HOẠT_ĐỘNG_1_TỔ_CHỨC===
<olive>- HS xác định tọa độ mốc chủ quyền biển đảo Việt Nam trên bản đồ số trong tình huống khởi động.</olive>
===END===

===LTCM_PHẨM_CHẤT===
<crimson>- Bồi dưỡng lý tưởng sống và trách nhiệm công dân (QĐ 2546/QĐ-BGDĐT): HS viết đoạn phản hồi thể hiện trách nhiệm với cộng đồng.</crimson>
===END===

===LCPCTN_HOẠT_ĐỘNG_4_BƯỚC_2===
<indigo>- Nhóm HS lập bảng đối chiếu tổng chi phí hai phương án tài chính và nêu nguyên tắc chi tiêu minh bạch (Mạch 3 — QĐ 2907/QĐ-BGDĐT).</indigo>
===END===
`;

const parsed = parseAllNLSSections(sampleAiOutput);
assert.equal(parsed.length, 7);
assert.deepEqual(
  parsed.map((s) => s.prefix),
  ['ATM', 'BDKH', 'HCM', 'LCPCTN', 'GDQPAN', 'LTCM', 'LCPCTN']
);

// Kiểm tra preview sạch đẹp cho tất cả marker mới
const cleanPreview = getCleanResultForPreview(sampleAiOutput);
assert.ok(!cleanPreview.includes('===ATM_'));
assert.ok(!cleanPreview.includes('===HCM_'));
assert.ok(!cleanPreview.includes('===LCPCTN_'));
assert.ok(!cleanPreview.includes('===END==='));

// Kiểm tra inject trực tiếp vào DOCX chuẩn CV 5512:
// ATM & BDKH chèn dưới "2. Về năng lực"; HCM, LCPCTN, LTCM chèn dưới "3. Về phẩm chất"; Bước 2 chèn đúng dưới "Bước 2:" của Hoạt động 4!
const cv5512Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>I. MỤC TIÊU</w:t></w:r></w:p>
    <w:p><w:r><w:t>1. Về kiến thức</w:t></w:r></w:p>
    <w:p><w:r><w:t>2. Về năng lực</w:t></w:r></w:p>
    <w:p><w:r><w:t>- Năng lực toán học gốc.</w:t></w:r></w:p>
    <w:p><w:r><w:t>3. Về phẩm chất</w:t></w:r></w:p>
    <w:p><w:r><w:t>- Chăm chỉ, trung thực gốc.</w:t></w:r></w:p>
    <w:p><w:r><w:t>III. TIẾN TRÌNH DẠY HỌC</w:t></w:r></w:p>
    <w:p><w:r><w:t>Hoạt động 1: Khởi động</w:t></w:r></w:p>
    <w:p><w:r><w:t>d) Tổ chức thực hiện</w:t></w:r></w:p>
    <w:p><w:r><w:t>Hoạt động 4: Vận dụng</w:t></w:r></w:p>
    <w:p><w:r><w:t>d) Tổ chức thực hiện</w:t></w:r></w:p>
    <w:p><w:r><w:t>Bước 1: Giao nhiệm vụ</w:t></w:r></w:p>
    <w:p><w:r><w:t>Bước 2: Thực hiện nhiệm vụ</w:t></w:r></w:p>
    <w:p><w:r><w:t>Bước 3: Báo cáo, thảo luận</w:t></w:r></w:p>
    <w:sectPr/>
  </w:body>
</w:document>`;

const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
</Types>`;

const zip = new JSZip();
zip.file('[Content_Types].xml', contentTypesXml);
zip.file('word/document.xml', cv5512Xml);
const rawBytes = await zip.generateAsync({ type: 'uint8array' });
const ab = rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength) as ArrayBuffer;

const injection = await injectAdditionsIntoDocx(
  ab,
  parsed.map((s) => ({
    marker: s.marker,
    anchorId: s.anchorId,
    searchPatterns: s.searchPatterns,
    findNextTableCell: s.findNextTableCell,
    cellLabelPatterns: s.cellLabelPatterns,
    scopePatterns: s.scopePatterns,
    contentXml: convertMarkdownToWordXml(s.content, 'addition'),
  }))
);

assert.equal(injection.insertedCount, 7);
assert.deepEqual(injection.fallbackMarkers, []);

const outZip = await JSZip.loadAsync(await injection.blob.arrayBuffer());
const outXml = await outZip.file('word/document.xml')!.async('string');

// Kiểm tra vị trí chính xác:
// ATM & BDKH nằm sau "2. Về năng lực" và trước "3. Về phẩm chất"
assert.ok(outXml.indexOf('2. Về năng lực') < outXml.indexOf('Giáo dục an toàn mạng'));
assert.ok(outXml.indexOf('Giáo dục an toàn mạng') < outXml.indexOf('3. Về phẩm chất'));
assert.ok(outXml.indexOf('Tích hợp BĐKH') < outXml.indexOf('3. Về phẩm chất'));

// HCM, LCPCTN, LTCM nằm sau "3. Về phẩm chất" và trước "III. TIẾN TRÌNH DẠY HỌC"
assert.ok(outXml.indexOf('3. Về phẩm chất') < outXml.indexOf('Học tập và làm theo Bác'));
assert.ok(outXml.indexOf('Học tập và làm theo Bác') < outXml.indexOf('III. TIẾN TRÌNH DẠY HỌC'));
assert.ok(outXml.indexOf('3. Về phẩm chất') < outXml.indexOf('Giáo dục tiết kiệm, chống lãng phí'));
assert.ok(outXml.indexOf('Giáo dục tiết kiệm, chống lãng phí') < outXml.indexOf('III. TIẾN TRÌNH DẠY HỌC'));

// Mã màu Word XML chuẩn cho 6 thẻ màu mới
assert.ok(outXml.includes('w:color w:val="0369A1"'), 'Thiếu màu cyan cho An toàn mạng');
assert.ok(outXml.includes('w:color w:val="0F766E"'), 'Thiếu màu teal cho BĐKH-PCTT');
assert.ok(outXml.includes('w:color w:val="B45309"'), 'Thiếu màu amber cho Tư tưởng HCM');
assert.ok(outXml.includes('w:color w:val="4338CA"'), 'Thiếu màu indigo cho Liêm chính - Tiết kiệm');
assert.ok(outXml.includes('w:color w:val="3F6212"'), 'Thiếu màu olive cho GDQPAN');
assert.ok(outXml.includes('w:color w:val="BE123C"'), 'Thiếu màu crimson cho Lý tưởng cách mạng');

// Bước 2 của Hoạt động 4 nằm đúng giữa Bước 2 và Bước 3
assert.ok(outXml.indexOf('Bước 2: Thực hiện nhiệm vụ') < outXml.indexOf('Nhóm HS lập bảng đối chiếu tổng chi phí'));
assert.ok(outXml.indexOf('Nhóm HS lập bảng đối chiếu tổng chi phí') < outXml.indexOf('Bước 3: Báo cáo, thảo luận'));

console.log('All 9-content framework, 3-level matrix, legal citations, section parser, and DOCX XML injection tests passed!');
