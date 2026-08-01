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
