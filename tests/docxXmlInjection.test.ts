import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  extractDocxTextAnchors,
  injectAdditionsIntoDocx,
} from '../services/docxXmlInjection.ts';

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
 xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
 xmlns:o="urn:schemas-microsoft-com:office:office">
  <w:body>
    <w:p w:rsidR="001"><w:r><w:t>I. MỤC TIÊU</w:t></w:r></w:p>
    <w:tbl><w:tblPr/><w:tr><w:tc><w:tcPr/>
      <w:p><w:r><w:t>Nội dung trong bảng</w:t></w:r></w:p>
    </w:tc></w:tr></w:tbl>
    <w:p><w:r><w:t>Phương trình </w:t></w:r><m:oMath><m:r><m:t>x=1</m:t></m:r></m:oMath><w:object><o:OLEObject Type="Embed" ProgID="Equation.DSMT4"/></w:object></w:p>
    <w:sectPr/>
  </w:body>
</w:document>`;

const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="bin" ContentType="application/vnd.openxmlformats-officedocument.oleObject"/>
  <Default Extension="png" ContentType="image/png"/>
</Types>`;

const embeddingBytes = new Uint8Array([0, 77, 97, 116, 104, 84, 121, 112, 101, 255]);
const imageBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
const nlsAdditionXml = '<w:p><w:r><w:t>Năng lực số bổ sung</w:t></w:r></w:p>';
const bilingualAdditionXml = '<w:p><w:r><w:rPr><w:i/></w:rPr><w:t>Content in the table</w:t></w:r></w:p>';

const sourceZip = new JSZip();
sourceZip.file('[Content_Types].xml', contentTypesXml);
sourceZip.file('word/document.xml', documentXml);
sourceZip.file('word/embeddings/Equation1.bin', embeddingBytes);
sourceZip.file('word/media/image1.png', imageBytes);

const originalDocx = await sourceZip.generateAsync({ type: 'uint8array' });
const sourceArrayBuffer = originalDocx.buffer.slice(
  originalDocx.byteOffset,
  originalDocx.byteOffset + originalDocx.byteLength
) as ArrayBuffer;

const anchors = await extractDocxTextAnchors(sourceArrayBuffer);
assert.equal(anchors.length, 3);
assert.equal(anchors[0].id, 'DOCX_P_0001');
assert.equal(anchors[1].text, 'Nội dung trong bảng');
assert.equal(anchors[1].inTable, true);
assert.equal(anchors[2].hasMathOrOle, true);

const result = await injectAdditionsIntoDocx(sourceArrayBuffer, [
  {
    marker: 'NLS_MỤC_TIÊU',
    searchPatterns: ['I. MỤC TIÊU'],
    contentXml: nlsAdditionXml,
  },
  {
    marker: `BI_${anchors[1].id}`,
    anchorId: anchors[1].id,
    contentXml: bilingualAdditionXml,
  },
]);

assert.equal(result.insertedCount, 2);
assert.deepEqual(result.fallbackMarkers, []);

const outputZip = await JSZip.loadAsync(await result.blob.arrayBuffer());
const outputDocumentXml = await outputZip.file('word/document.xml')!.async('string');
const outputEmbedding = await outputZip.file('word/embeddings/Equation1.bin')!.async('uint8array');
const outputImage = await outputZip.file('word/media/image1.png')!.async('uint8array');

assert.ok(outputDocumentXml.includes('<w:tbl><w:tblPr/><w:tr><w:tc><w:tcPr/>'));
assert.ok(outputDocumentXml.includes('<m:oMath><m:r><m:t>x=1</m:t></m:r></m:oMath>'));
assert.ok(outputDocumentXml.includes('<w:object><o:OLEObject Type="Embed" ProgID="Equation.DSMT4"/></w:object>'));
assert.equal(outputDocumentXml.match(/I\. MỤC TIÊU/g)?.length, 1);
assert.ok(outputDocumentXml.indexOf('I. MỤC TIÊU') < outputDocumentXml.indexOf('Năng lực số bổ sung'));
assert.ok(outputDocumentXml.indexOf('Nội dung trong bảng') < outputDocumentXml.indexOf('Content in the table'));
assert.ok(outputDocumentXml.indexOf('Content in the table') < outputDocumentXml.indexOf('</w:tc>'));
assert.equal(
  outputDocumentXml.replace(nlsAdditionXml, '').replace(bilingualAdditionXml, ''),
  documentXml,
  'Toàn bộ XML gốc phải giữ nguyên; đầu ra chỉ được có thêm các khối chèn.'
);
assert.deepEqual(outputEmbedding, embeddingBytes);
assert.deepEqual(outputImage, imageBytes);

console.log('DOCX XML Injection: preserved tables, MathType/OLE, media and inserted content only.');


const ktdDocumentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Hoạt động 2.1: Khám phá mệnh đề</w:t></w:r></w:p>
    <w:tbl><w:tblPr/><w:tr>
      <w:tc><w:tcPr><w:tcW w:w="1800" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Chuyển giao</w:t></w:r></w:p></w:tc>
      <w:tc><w:tcPr><w:tcW w:w="7200" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="both"/></w:pPr><w:r><w:t>GV giao nhiệm vụ 2.1.</w:t></w:r></w:p></w:tc>
    </w:tr><w:tr>
      <w:tc><w:tcPr/><w:p><w:r><w:t>Thực hiện</w:t></w:r></w:p></w:tc>
      <w:tc><w:tcPr/><w:p><w:r><w:t>HS thực hiện nhiệm vụ 2.1.</w:t></w:r></w:p></w:tc>
    </w:tr></w:tbl>
    <w:p><w:r><w:t>Hoạt động 3.4: Luyện tập</w:t></w:r></w:p>
    <w:tbl><w:tblPr/><w:tr>
      <w:tc><w:tcPr/><w:p><w:r><w:t>Chuyển giao</w:t></w:r></w:p></w:tc>
      <w:tc><w:tcPr/><w:p><w:r><w:t>GV giao nhiệm vụ 3.4.</w:t></w:r></w:p></w:tc>
    </w:tr><w:tr>
      <w:tc><w:tcPr/><w:p><w:r><w:t>Thực hiện</w:t></w:r></w:p></w:tc>
      <w:tc><w:tcPr/><w:p><w:r><w:t>HS thực hiện nhiệm vụ 3.4.</w:t></w:r></w:p></w:tc>
    </w:tr></w:tbl><w:sectPr/>
  </w:body>
</w:document>`;

const ktdZip = new JSZip();
ktdZip.file('[Content_Types].xml', contentTypesXml);
ktdZip.file('word/document.xml', ktdDocumentXml);
const ktdBytes = await ktdZip.generateAsync({ type: 'uint8array' });
const ktdArrayBuffer = ktdBytes.buffer.slice(ktdBytes.byteOffset, ktdBytes.byteOffset + ktdBytes.byteLength) as ArrayBuffer;
const ktdResult = await injectAdditionsIntoDocx(ktdArrayBuffer, [
  { marker: 'NLS_HOẠT_ĐỘNG_2_1_CHUYỂN_GIAO', searchPatterns: ['Hoạt động 2.1'], cellLabelPatterns: ['Chuyển giao'], findNextTableCell: true, contentXml: '<w:p><w:r><w:t>NLS 2.1 (3.4NC1a)</w:t></w:r></w:p>' },
  { marker: 'NLS_HOẠT_ĐỘNG_3_4_THỰC_HIỆN', searchPatterns: ['Hoạt động 3.4'], cellLabelPatterns: ['Thực hiện'], findNextTableCell: true, contentXml: '<w:p><w:r><w:t>NLS 3.4 (1.2NC1a)</w:t></w:r></w:p>' },
]);
assert.equal(ktdResult.insertedCount, 2);
assert.deepEqual(ktdResult.approximateMarkers, []);
assert.deepEqual(ktdResult.fallbackMarkers, []);
const ktdOutputZip = await JSZip.loadAsync(await ktdResult.blob.arrayBuffer());
const ktdOutputXml = await ktdOutputZip.file('word/document.xml')!.async('string');
assert.ok(ktdOutputXml.indexOf('GV giao nhiệm vụ 2.1.') < ktdOutputXml.indexOf('NLS 2.1 (3.4NC1a)'));
assert.ok(ktdOutputXml.indexOf('NLS 2.1 (3.4NC1a)') < ktdOutputXml.indexOf('HS thực hiện nhiệm vụ 2.1.'));
assert.ok(ktdOutputXml.indexOf('HS thực hiện nhiệm vụ 3.4.') < ktdOutputXml.indexOf('NLS 3.4 (1.2NC1a)'));
assert.ok(ktdOutputXml.indexOf('NLS 3.4 (1.2NC1a)') < ktdOutputXml.lastIndexOf('</w:tc>'));
console.log('KTD XML Injection: inserted scoped activities into their matching table cells.');


const stepDocumentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Hoạt động 4: Luyện tập</w:t></w:r></w:p>
    <w:p><w:r><w:t>d) Tổ chức thực hiện:</w:t></w:r></w:p>
    <w:p><w:r><w:t>Bước 1: Giao nhiệm vụ</w:t></w:r></w:p>
    <w:p><w:r><w:t>- GV nêu nhiệm vụ gốc.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Bước 2: Thực hiện nhiệm vụ</w:t></w:r></w:p>
    <w:p><w:r><w:t>- HS thực hiện nhiệm vụ gốc.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Bước 3: Báo cáo, thảo luận</w:t></w:r></w:p>
    <w:p><w:r><w:t>- HS báo cáo kết quả.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Bước 4: Kết luận, nhận định</w:t></w:r></w:p>
    <w:p><w:r><w:t>- GV kết luận.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Hoạt động 5: Vận dụng</w:t></w:r></w:p>
    <w:sectPr/>
  </w:body>
</w:document>`;
const stepZip = new JSZip();
stepZip.file('[Content_Types].xml', contentTypesXml);
stepZip.file('word/document.xml', stepDocumentXml);
const stepBytes = await stepZip.generateAsync({ type: 'uint8array' });
const stepArrayBuffer = stepBytes.buffer.slice(stepBytes.byteOffset, stepBytes.byteOffset + stepBytes.byteLength) as ArrayBuffer;
const stepResult = await injectAdditionsIntoDocx(stepArrayBuffer, [
  { marker: 'NLS_HOẠT_ĐỘNG_4_BƯỚC_1', scopePatterns: ['Hoạt động 4'], searchPatterns: ['Bước 1:'], contentXml: '<w:p><w:r><w:t>NLS bước 1 (1.1NC1a)</w:t></w:r></w:p>' },
  { marker: 'NLS_HOẠT_ĐỘNG_4_BƯỚC_2', scopePatterns: ['Hoạt động 4'], searchPatterns: ['Bước 2:'], contentXml: '<w:p><w:r><w:t>NLS bước 2 (2.4NC1a)</w:t></w:r></w:p>' },
  { marker: 'NLS_HOẠT_ĐỘNG_4_BƯỚC_3', scopePatterns: ['Hoạt động 4'], searchPatterns: ['Bước 3:'], contentXml: '<w:p><w:r><w:t>NLS bước 3 (3.1NC1a)</w:t></w:r></w:p>' },
  { marker: 'NLS_HOẠT_ĐỘNG_4_BƯỚC_4', scopePatterns: ['Hoạt động 4'], searchPatterns: ['Bước 4:'], contentXml: '<w:p><w:r><w:t>NLS bước 4 (5.3NC1a)</w:t></w:r></w:p>' },
]);
assert.equal(stepResult.insertedCount, 4);
assert.deepEqual(stepResult.fallbackMarkers, []);
const stepOutputZip = await JSZip.loadAsync(await stepResult.blob.arrayBuffer());
const stepOutputXml = await stepOutputZip.file('word/document.xml')!.async('string');
assert.ok(stepOutputXml.indexOf('Bước 1: Giao nhiệm vụ') < stepOutputXml.indexOf('NLS bước 1 (1.1NC1a)'));
assert.ok(stepOutputXml.indexOf('NLS bước 1 (1.1NC1a)') < stepOutputXml.indexOf('Bước 2: Thực hiện nhiệm vụ'));
assert.ok(stepOutputXml.indexOf('Bước 2: Thực hiện nhiệm vụ') < stepOutputXml.indexOf('NLS bước 2 (2.4NC1a)'));
assert.ok(stepOutputXml.indexOf('NLS bước 2 (2.4NC1a)') < stepOutputXml.indexOf('Bước 3: Báo cáo, thảo luận'));
assert.ok(stepOutputXml.indexOf('Bước 3: Báo cáo, thảo luận') < stepOutputXml.indexOf('NLS bước 3 (3.1NC1a)'));
assert.ok(stepOutputXml.indexOf('NLS bước 3 (3.1NC1a)') < stepOutputXml.indexOf('Bước 4: Kết luận, nhận định'));
assert.ok(stepOutputXml.indexOf('Bước 4: Kết luận, nhận định') < stepOutputXml.indexOf('NLS bước 4 (5.3NC1a)'));
console.log('Step XML Injection: inserted competence content after the matching Bước 1-4 headings.');
