# Sửa lỗi XML Injection — Nội dung NLS không vào ô bảng (chế độ Toán KTD)

Phạm vi: `services/docxXmlInjection.ts`, `components/ResultDisplay.tsx`, `services/geminiService.ts`. Kết luận rút từ code bạn gửi; file `.docx` gốc không đọc được nội dung trên hệ thống này nên các nhận định về XML của Word dựa trên chuẩn OOXML và ảnh chụp bảng bạn cung cấp.

## 1. Bốn nguyên nhân, xếp theo mức độ

### Lỗi A \(nghiêm trọng nhất\) — regex đọc `<w:t>` sai 1 ký tự, mọi đoạn văn bị coi là rỗng

`docxXmlInjection.ts`, dòng 65:

```typescript
const textRegex = /<w:t(?:\s[^>]*)?>([\\s\\S]*?)<\/w:t>/g;
```

Trong **regex literal**, `[\\s\\S]` không phải "mọi ký tự" mà là lớp ký tự gồm đúng 3 ký tự : `\`, `s`, `S` \(cú pháp `[\\s\\S]` chỉ đúng khi viết trong chuỗi cho `new RegExp("...")`\). Hậu quả: `<w:t>Chuyển giao</w:t>` không khớp, `extractParagraphText()` trả về `""` cho gần như mọi đoạn. Từ đó:

- `normalizeText('').includes(pattern)` luôn `false` → **không marker nào tìm được anchor**, kể cả `NLS_MỤC_TIÊU` với pattern "MỤC TIÊU" có trong mọi giáo án. Đây chính là ảnh 2 : 7/7 khối rơi xuống "NỘI DUNG AI BỔ SUNG CHƯA XÁC ĐỊNH ĐƯỢC VỊ TRÍ".

- `extractDocxTextAnchors()` lọc `text.length > 0` → danh mục neo song ngữ cũng rỗng.

Dòng 77 ngay bên dưới viết đúng \(`[\s\S]`\), nên đây là lỗi gõ nhầm chứ không phải quy ước của dự án.

### Lỗi B — đếm thẻ `<w:tc` bắt nhầm `<w:tcPr>`, `<w:tcW`, `<w:tcBorders>`

`findTableCellInsertionPoint()` bước 5 dùng `indexOf('<w:tc', …)` để tăng `depth`, nhưng `indexOf('</w:tc>')` để giảm. Ô bảng Word luôn mở đầu bằng `<w:tc><w:tcPr><w:tcW …/>…</w:tcPr>`: mỗi ô làm `depth` tăng thêm 2–4 lần nhưng chỉ giảm 1 → `depth` không bao giờ về 0 → `contentTcEnd = -1` → fallback. Kể cả sửa xong Lỗi A, KTD vẫn thất bại 100% vì lỗi này. Bước 3 \(`indexOf('<w:tc', afterLabelTcEnd)`\) và `inTable` cũng dùng tiền tố `<w:tc` không kiểm tra ký tự kế tiếp.

### Lỗi C — `ResultDisplay.tsx` không hiểu hoạt động 2 cấp \("2.1", "3.4"\)

Marker Gemini trả: `NLS_HOẠT_ĐỘNG_2_1_CHUYỂN_GIAO`. Dòng 118–120:

```typescript
const parts = marker.replace('HOẠT_ĐỘNG_', '').split('_');
const actNum = parts[0];                   // "2"
const subPart = parts.slice(1).join('_');  // "1_CHUYỂN_GIAO"  ← không khớp nhánh nào
```

`subPart` rơi vào `else` → `searchPatterns = actPatterns` \("Hoạt động 2"\), trong khi dòng 384 vẫn bật `findNextTableCell` vì `marker.includes('CHUYỂN_GIAO')`. Injector đi tìm tiêu đề "Hoạt động 2" **trong bảng** \(`candidate.inTable`\) → không có → fallback. Prompt KTD \(geminiService dòng 550–551\) chỉ dạy mẫu `HOẠT_ĐỘNG_X_…` với X một cấp, nên Gemini tự chế `2_1`.

### Lỗi D — nhãn ô không gắn với hoạt động và quá mơ hồ

Với KTD, `searchPatterns = ['Thực hiện', …]`, tìm `includes` trên mọi đoạn trong bảng theo thứ tự tài liệu. "thực hiện" xuất hiện trong "Chuyển giao nhiệm vụ… HS thực hiện", trong ô nội dung, và luôn khớp **bảng của hoạt động đầu tiên** cho mọi hoạt động. Cần hai tầng : tiêu đề hoạt động xác định phạm vi → nhãn ô cột trái xác định hàng.

### Lỗi phụ — LaTeX in thô và `<w:t>` thiếu `xml:space`

`$\sqrt{10}$`, `$x^2 \le 0$`, `$\Delta$` lọt vào Word. `<w:t>` không có `xml:space="preserve"` nên khoảng trắng đầu/cuối bị Word cắt.

## 2. Thay toàn bộ `services/docxXmlInjection.ts`

Giữ nguyên cách tiếp cận chuỗi + offset \(không dùng `DOMParser`/`XMLSerializer` để tránh Word phàn nàn về namespace khi serialize lại\). Toàn bộ so khớp thẻ dùng hàm kiểm tra biên \(`<w:tc` phải theo sau bởi `>`, khoảng trắng hoặc `/`\).

```typescript
import JSZip from 'jszip';
import type { DocxTextAnchor } from '../types';

const WORD_DOCUMENT_PATH = 'word/document.xml';
const WORD_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface WordParagraphMatch {
  id: string;
  paragraphIndex: number;
  start: number;
  end: number;
  xml: string;
  text: string;
  inTable: boolean;
  isFirstCellOfRow: boolean; // đoạn nằm trong ô đầu tiên của một hàng (ô nhãn)
  hasMathOrOle: boolean;
}

export interface DocxXmlAddition {
  marker: string;
  contentXml: string;
  /** Chế độ thường: đoạn neo. Chế độ KTD: tiêu đề hoạt động (xác định PHẠM VI tìm bảng). */
  searchPatterns?: string[];
  /** Chế độ KTD: nhãn ô cột trái, ví dụ ["Chuyển giao"] hoặc ["Thực hiện"]. */
  cellLabelPatterns?: string[];
  anchorId?: string;
  findNextTableCell?: boolean;
}

export interface DocxInjectionResult {
  blob: Blob;
  insertedCount: number;
  fallbackMarkers: string[];
  /** KTD: tìm được hoạt động nhưng không thấy ô nhãn → đã chèn ngay sau bảng/tiêu đề. */
  approximateMarkers: string[];
  originalParagraphCount: number;
}

// ---------- Tiện ích chuỗi ----------

const decodeXmlText = (value: string): string =>
  value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const normalizeText = (value: string): string =>
  value
    .normalize('NFC')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[*_#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('vi-VN');

/** Ký tự đứng sau tên thẻ phải là biên, để "<w:tc" không bắt nhầm "<w:tcPr". */
const isTagBoundary = (c: string): boolean =>
  c === '>' || c === ' ' || c === '/' || c === '\t' || c === '\n' || c === '\r';

const nextOpenTagAfter = (xml: string, tag: string, pos: number): number => {
  let i = xml.indexOf(`<${tag}`, pos);
  while (i >= 0 && !isTagBoundary(xml.charAt(i + tag.length + 1))) {
    i = xml.indexOf(`<${tag}`, i + 1);
  }
  return i;
};

const lastOpenTagBefore = (xml: string, tag: string, pos: number): number => {
  let i = xml.lastIndexOf(`<${tag}`, pos);
  while (i >= 0 && !isTagBoundary(xml.charAt(i + tag.length + 1))) {
    i = xml.lastIndexOf(`<${tag}`, i - 1);
  }
  return i;
};

/** Trả về vị trí của "</tag>" đóng đúng thẻ mở tại openPos (có xử lý lồng nhau). */
const findClosingTag = (xml: string, tag: string, openPos: number): number => {
  const closeToken = `</${tag}>`;
  let depth = 0;
  let pos = openPos;
  while (pos < xml.length) {
    const nextOpen = nextOpenTagAfter(xml, tag, pos);
    const nextClose = xml.indexOf(closeToken, pos);
    if (nextClose < 0) return -1;
    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1;
      pos = nextOpen + tag.length + 1;
    } else {
      depth -= 1;
      if (depth === 0) return nextClose;
      pos = nextClose + closeToken.length;
    }
  }
  return -1;
};

// ---------- Đọc đoạn văn ----------

const extractParagraphText = (paragraphXml: string): string => {
  const parts: string[] = [];
  // Sửa lỗi A: [\s\S] (không phải [\\s\\S]); tab/br tính là khoảng trắng.
  const tokenRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(?:tab|br|cr)\s*\/>/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(paragraphXml)) !== null) {
    parts.push(m[1] !== undefined ? decodeXmlText(m[1]) : ' ');
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
};

const getWordParagraphs = (documentXml: string): WordParagraphMatch[] => {
  const paragraphs: WordParagraphMatch[] = [];
  // Chấp nhận cả đoạn rỗng tự đóng <w:p w:rsidR="..."/> (Word hay sinh ra).
  const paragraphRegex = /<w:p(?:\s[^>]*?)?(?:\/>|>[\s\S]*?<\/w:p>)/g;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = paragraphRegex.exec(documentXml)) !== null) {
    const start = match.index;
    const xml = match[0];
    const lastTcOpen = lastOpenTagBefore(documentXml, 'w:tc', start);
    const lastTcClose = documentXml.lastIndexOf('</w:tc>', start);
    const lastTrOpen = lastOpenTagBefore(documentXml, 'w:tr', start);
    const inTable = lastTcOpen > lastTcClose;

    paragraphs.push({
      id: `DOCX_P_${String(index + 1).padStart(4, '0')}`,
      paragraphIndex: index,
      start,
      end: start + xml.length,
      xml,
      text: extractParagraphText(xml),
      inTable,
      isFirstCellOfRow: inTable && lastTrOpen > lastTcClose,
      hasMathOrOle: /<(?:m:oMath|m:oMathPara|w:object|o:OLEObject)\b/.test(xml),
    });
    index += 1;
  }
  return paragraphs;
};

const readDocumentXml = async (
  arrayBuffer: ArrayBuffer
): Promise<{ zip: JSZip; documentXml: string }> => {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const file = zip.file(WORD_DOCUMENT_PATH);
  if (!file) throw new Error('File DOCX không hợp lệ: thiếu word/document.xml.');
  return { zip, documentXml: await file.async('string') };
};

export const extractDocxTextAnchors = async (
  arrayBuffer: ArrayBuffer
): Promise<DocxTextAnchor[]> => {
  const { documentXml } = await readDocumentXml(arrayBuffer);
  return getWordParagraphs(documentXml)
    .filter((p) => p.text.length > 0)
    .map(({ id, paragraphIndex, text, inTable, hasMathOrOle }) => ({
      id,
      paragraphIndex,
      text,
      inTable,
      hasMathOrOle,
    }));
};

// ---------- Chế độ thường ----------

const findParagraphForAddition = (
  paragraphs: WordParagraphMatch[],
  addition: DocxXmlAddition
): WordParagraphMatch | undefined => {
  if (addition.anchorId) {
    const m = /^DOCX_P_(\d+)$/.exec(addition.anchorId);
    return m ? paragraphs[Number(m[1]) - 1] : undefined;
  }
  const patterns = (addition.searchPatterns || []).map(normalizeText).filter(Boolean);

  // Ưu tiên tiêu đề (ngoài bảng, bắt đầu bằng pattern), sau đó mới tìm lỏng.
  for (const pattern of patterns) {
    const hit = paragraphs.find((p) => !p.inTable && normalizeText(p.text).startsWith(pattern));
    if (hit) return hit;
  }
  for (const pattern of patterns) {
    const hit = paragraphs.find((p) => normalizeText(p.text).includes(pattern));
    if (hit) return hit;
  }
  return undefined;
};

// ---------- Chế độ KTD: phạm vi hoạt động → hàng nhãn → ô nội dung ----------

const ACTIVITY_HEADING_REGEX = /^(?:hoạt động|hđ)\s*(\d+(?:\.\d+)*)/;

const getActivityNumber = (normalizedText: string): string | undefined =>
  ACTIVITY_HEADING_REGEX.exec(normalizedText)?.[1];

interface ActivityScope {
  heading: WordParagraphMatch;
  start: number; // sau tiêu đề hoạt động
  end: number;   // trước tiêu đề hoạt động kế tiếp (không tính hoạt động con)
}

const findActivityScope = (
  paragraphs: WordParagraphMatch[],
  scopePatterns: string[]
): ActivityScope | undefined => {
  const patterns = scopePatterns.map(normalizeText).filter(Boolean);
  let heading: WordParagraphMatch | undefined;

  for (const pattern of patterns) {
    heading = paragraphs.find((p) => !p.inTable && normalizeText(p.text).startsWith(pattern));
    if (heading) break;
  }
  if (!heading) {
    for (const pattern of patterns) {
      heading = paragraphs.find((p) => normalizeText(p.text).includes(pattern));
      if (heading) break;
    }
  }
  if (!heading) return undefined;

  const headingNumber = getActivityNumber(normalizeText(heading.text));
  const nextHeading = paragraphs.find((p) => {
    if (p.start <= heading!.end || p.inTable) return false;
    const n = getActivityNumber(normalizeText(p.text));
    if (!n) return false;
    if (!headingNumber) return true;
    // "Hoạt động 2.1" vẫn thuộc phạm vi của "Hoạt động 2"
    return n !== headingNumber && !n.startsWith(`${headingNumber}.`);
  });

  return {
    heading,
    start: heading.end,
    end: nextHeading ? nextHeading.start : Number.MAX_SAFE_INTEGER,
  };
};

/** Kế thừa <w:pPr> (căn lề, giãn dòng) của đoạn cuối trong ô để dòng chèn không lệch định dạng. */
const inheritCellParagraphProps = (cellXml: string, contentXml: string): string => {
  const pPrs = cellXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/g);
  if (!pPrs) return contentXml;
  const inherited = pPrs[pPrs.length - 1]
    .replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, '')   // bỏ định dạng dấu đoạn
    .replace(/<w:numPr>[\s\S]*?<\/w:numPr>/, ''); // bỏ đánh số/bullet tự động (dòng chèn đã có "- ")
  return contentXml.replace(/<w:p>(?!<w:pPr>)/g, `<w:p>${inherited}`);
};

interface CellInsertion {
  position: number;
  contentXml: string;
  exact: boolean;
}

const findTableCellInsertion = (
  xml: string,
  paragraphs: WordParagraphMatch[],
  addition: DocxXmlAddition
): CellInsertion | undefined => {
  const scope = findActivityScope(paragraphs, addition.searchPatterns || []);
  const labels = (addition.cellLabelPatterns || []).map(normalizeText).filter(Boolean);
  const from = scope ? scope.start : 0;
  const to = scope ? scope.end : Number.MAX_SAFE_INTEGER;

  let labelParagraph: WordParagraphMatch | undefined;
  for (const label of labels) {
    labelParagraph = paragraphs.find(
      (p) =>
        p.start >= from &&
        p.start < to &&
        p.isFirstCellOfRow &&
        p.text.length <= 60 && // ô nhãn ngắn; loại ô nội dung có chứa chữ "thực hiện"
        normalizeText(p.text).startsWith(label)
    );
    if (labelParagraph) break;
  }

  if (!labelParagraph) {
    if (!scope) {
      console.warn(`[KTD] ${addition.marker}: không tìm thấy tiêu đề hoạt động.`);
      return undefined;
    }
    // Gần đúng: chèn ngay sau bảng đầu tiên trong phạm vi, hoặc sau tiêu đề nếu không có bảng.
    const tblStart = nextOpenTagAfter(xml, 'w:tbl', scope.start);
    if (tblStart >= 0 && tblStart < to) {
      const tblEnd = findClosingTag(xml, 'w:tbl', tblStart);
      if (tblEnd >= 0) {
        console.warn(`[KTD] ${addition.marker}: không thấy ô nhãn, chèn sau bảng.`);
        return { position: tblEnd + '</w:tbl>'.length, contentXml: addition.contentXml, exact: false };
      }
    }
    console.warn(`[KTD] ${addition.marker}: không thấy bảng, chèn sau tiêu đề hoạt động.`);
    return { position: scope.heading.end, contentXml: addition.contentXml, exact: false };
  }

  const labelTcEnd = xml.indexOf('</w:tc>', labelParagraph.end);
  if (labelTcEnd < 0) return undefined;

  const contentTcStart = nextOpenTagAfter(xml, 'w:tc', labelTcEnd);
  const trEnd = xml.indexOf('</w:tr>', labelTcEnd);
  if (contentTcStart < 0 || (trEnd >= 0 && trEnd < contentTcStart)) {
    console.warn(`[KTD] ${addition.marker}: hàng "${labelParagraph.text}" chỉ có một ô.`);
    return undefined;
  }

  const contentTcEnd = findClosingTag(xml, 'w:tc', contentTcStart);
  if (contentTcEnd < 0) return undefined;

  const cellXml = xml.slice(contentTcStart, contentTcEnd);
  console.log(`[KTD] ${addition.marker} → ô nội dung của hàng "${labelParagraph.text}".`);
  return {
    position: contentTcEnd, // ngay trước </w:tc> → cuối ô nội dung
    contentXml: inheritCellParagraphProps(cellXml, addition.contentXml),
    exact: true,
  };
};

// ---------- Hàm chính ----------

interface InsertionPoint {
  position: number;
  contentXml: string;
  marker: string;
}

export const injectAdditionsIntoDocx = async (
  originalArrayBuffer: ArrayBuffer,
  additions: DocxXmlAddition[]
): Promise<DocxInjectionResult> => {
  if (additions.length === 0) {
    throw new Error('AI không trả về khối nội dung hợp lệ để chèn vào giáo án gốc.');
  }

  const { zip, documentXml: originalXml } = await readDocumentXml(originalArrayBuffer);
  const paragraphs = getWordParagraphs(originalXml);
  const fallbackAdditions: DocxXmlAddition[] = [];
  const approximateMarkers: string[] = [];
  const insertionPoints: InsertionPoint[] = [];

  for (const addition of additions) {
    if (addition.findNextTableCell) {
      const hit = findTableCellInsertion(originalXml, paragraphs, addition);
      if (hit) {
        insertionPoints.push({ position: hit.position, contentXml: hit.contentXml, marker: addition.marker });
        if (!hit.exact) approximateMarkers.push(addition.marker);
      } else {
        fallbackAdditions.push(addition);
      }
    } else {
      const paragraph = findParagraphForAddition(paragraphs, addition);
      if (paragraph) {
        insertionPoints.push({ position: paragraph.end, contentXml: addition.contentXml, marker: addition.marker });
      } else {
        fallbackAdditions.push(addition);
      }
    }
  }

  // Gộp các khối cùng vị trí, chèn từ SAU ra TRƯỚC để offset không lệch.
  const merged = new Map<number, string>();
  for (const ip of insertionPoints) {
    merged.set(ip.position, (merged.get(ip.position) || '') + ip.contentXml);
  }
  let documentXml = originalXml;
  for (const position of [...merged.keys()].sort((a, b) => b - a)) {
    documentXml = `${documentXml.slice(0, position)}${merged.get(position)}${documentXml.slice(position)}`;
  }

  if (fallbackAdditions.length > 0) {
    const fallbackXml = [
      '<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="12" w:space="1" w:color="FF0000"/></w:pBdr></w:pPr></w:p>',
      '<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>NỘI DUNG AI BỔ SUNG CHƯA XÁC ĐỊNH ĐƯỢC VỊ TRÍ</w:t></w:r></w:p>',
      ...fallbackAdditions.flatMap((a) => [
        `<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>[${escapeXml(a.marker)}]</w:t></w:r></w:p>`,
        a.contentXml,
      ]),
    ].join('');
    const sectPrIndex = documentXml.lastIndexOf('<w:sectPr');
    const bodyEndIndex = documentXml.lastIndexOf('</w:body>');
    const at = sectPrIndex >= 0 ? sectPrIndex : bodyEndIndex;
    if (at < 0) throw new Error('File DOCX không hợp lệ: thiếu thẻ đóng w:body.');
    documentXml = `${documentXml.slice(0, at)}${fallbackXml}${documentXml.slice(at)}`;
  }

  zip.file(WORD_DOCUMENT_PATH, documentXml);

  return {
    blob: await zip.generateAsync({
      type: 'blob',
      mimeType: WORD_MIME_TYPE,
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    }),
    insertedCount: additions.length - fallbackAdditions.length,
    fallbackMarkers: fallbackAdditions.map((a) => a.marker),
    approximateMarkers,
    originalParagraphCount: paragraphs.length,
  };
};
```

## 3. Sửa `components/ResultDisplay.tsx`

### 3.1 Interface `NLSSection` — thêm trường nhãn ô

```typescript
interface NLSSection {
  prefix: 'NLS' | 'DC' | 'AI' | 'BI' | 'GDHN';
  marker: string;
  content: string;
  searchPatterns: string[];
  cellLabelPatterns?: string[];   // KTD: nhãn ô cột trái
  anchorId?: string;
  findNextTableCell?: boolean;
}
```

Trong vòng `while` của `parseAllNLSSections`, ngay sau `let searchPatterns: string[] = [];` thêm :

```typescript
let cellLabelPatterns: string[] | undefined;
```

### 3.2 Nhánh `HOẠT_ĐỘNG_` \(dòng 117–193\) — thay phần đầu và hai nhánh KTD

Thay 3 dòng `parts / actNum / subPart` và khối `actPatterns` bằng:

```typescript
else if (marker.startsWith('HOẠT_ĐỘNG_')) {
  // Chấp nhận HOẠT_ĐỘNG_2 | HOẠT_ĐỘNG_2_1 | HOẠT_ĐỘNG_2.1, kèm VỊ_TRÍ ở cuối
  const rest = marker.replace('HOẠT_ĐỘNG_', '');
  const m = rest.match(/^(\d+(?:[._]\d+)*)(?:_(.+))?$/);
  const actNum = (m?.[1] ?? rest).replace(/_/g, '.');   // "2" hoặc "2.1"
  const subPart = m?.[2] ?? '';                          // "CHUYỂN_GIAO", "NỘI_DUNG"...
  const parentNum = actNum.split('.')[0];

  const actPatterns = [
    `Hoạt động ${actNum}:`, `Hoạt động ${actNum}.`, `Hoạt động ${actNum} `,
    `**Hoạt động ${actNum}`, `HOẠT ĐỘNG ${actNum}`, `HĐ ${actNum}:`,
    `Hoạt động ${actNum}`, `HĐ${actNum}`, `hoạt động ${actNum}`,
    // Nếu file gốc không đánh số con, lùi về hoạt động cha
    ...(actNum !== parentNum
      ? [`Hoạt động ${parentNum}:`, `Hoạt động ${parentNum}`, `HOẠT ĐỘNG ${parentNum}`]
      : []),
  ];
```

Các nhánh `NỘI_DUNG`, `SẢN_PHẨM`, `TỔ_CHỨC`, `MỤC_TIÊU_HĐ`, `BƯỚC_1..4`, `KẾT_LUẬN` giữ nguyên. Thay hai nhánh KTD \(dòng 180–189\) bằng :

```typescript
  } else if (subPart === 'CHUYỂN_GIAO') {
    searchPatterns = actPatterns;                      // tầng 1: phạm vi hoạt động
    cellLabelPatterns = ['Chuyển giao', 'Giao nhiệm vụ']; // tầng 2: nhãn ô cột trái
  } else if (subPart === 'THỰC_HIỆN') {
    searchPatterns = actPatterns;
    cellLabelPatterns = ['Thực hiện'];
  } else {
    searchPatterns = actPatterns;
  }
```

Nhánh `AI` \(dòng 339–342\) có cùng lỗi tách `parts`; áp dụng đúng đoạn `rest / m / actNum / subPart` ở trên.

### 3.3 Cờ KTD và push section \(dòng 383–392\)

```typescript
sections.push({
  prefix,
  marker: `${prefix}_${marker}`,
  content: sectionContent,
  searchPatterns,
  cellLabelPatterns,
  findNextTableCell: Boolean(cellLabelPatterns),
});
```

Bỏ biến `isKTDTableMarker` \(dùng `includes` nên bật cờ sai với marker không phải KTD\).

### 3.4 Truyền nhãn ô xuống injector \(dòng 530–542\)

```typescript
const injectionResult = await injectAdditionsIntoDocx(
  originalArrayBuffer,
  sections.map((section) => ({
    marker: section.marker,
    anchorId: section.anchorId,
    searchPatterns: section.searchPatterns,
    cellLabelPatterns: section.cellLabelPatterns,
    findNextTableCell: section.findNextTableCell,
    contentXml: convertMarkdownToWordXml(
      section.content,
      section.prefix === 'BI' ? 'bilingual' : 'addition'
    ),
  }))
);

console.log(
  `XML Injection: ${injectionResult.insertedCount}/${sections.length} khối có vị trí; ` +
  `${injectionResult.approximateMarkers.length} khối chèn gần đúng (sau bảng); ` +
  `${injectionResult.fallbackMarkers.length} khối xuống cuối tài liệu.`
);
if (injectionResult.approximateMarkers.length) console.warn('Gần đúng:', injectionResult.approximateMarkers);
if (injectionResult.fallbackMarkers.length) console.warn('Fallback:', injectionResult.fallbackMarkers);
```

### 3.5 `convertMarkdownToWordXml` — chuyển LaTeX sang Unicode và giữ khoảng trắng

Thêm hàm trước `convertMarkdownToWordXml`:

```typescript
const latexToUnicode = (text: string): string => {
  const convert = (f: string) =>
    f
      .replace(/\\sqrt\{([^}]*)\}/g, '√$1')
      .replace(/\\sqrt\s*(\d+)/g, '√$1')
      .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2')
      .replace(/\^\{?2\}?/g, '²').replace(/\^\{?3\}?/g, '³')
      .replace(/\^\{([^}]*)\}/g, '^$1')
      .replace(/\\(le|leq)\b/g, '≤').replace(/\\(ge|geq)\b/g, '≥')
      .replace(/\\(ne|neq)\b/g, '≠').replace(/\\approx\b/g, '≈')
      .replace(/\\Delta\b/g, 'Δ').replace(/\\pi\b/g, 'π').replace(/\\infty\b/g, '∞')
      .replace(/\\in\b/g, '∈').replace(/\\notin\b/g, '∉')
      .replace(/\\forall\b/g, '∀').replace(/\\exists\b/g, '∃')
      .replace(/\\Rightarrow\b/g, '⇒').replace(/\\Leftrightarrow\b/g, '⇔')
      .replace(/\\times\b/g, '×').replace(/\\cdot\b/g, '·').replace(/\\pm\b/g, '±')
      .replace(/\\mathbb\{([A-Z])\}/g, '$1')
      .replace(/\\[{}]/g, (s) => s[1])
      .replace(/\\[a-zA-Z]+/g, '')
      .replace(/[{}]/g, '');
  return text.replace(/\$\$([^$]+)\$\$/g, (_, f) => convert(f))
             .replace(/\$([^$\n]+)\$/g, (_, f) => convert(f));
};
```

Trong vòng lặp, đổi dòng `const content = escapeXml(processedLine);` thành :

```typescript
const content = escapeXml(latexToUnicode(processedLine));
```

Và ở tất cả các nhánh sinh `<w:t>${content}</w:t>` đổi thành `<w:t xml:space="preserve">${content}</w:t>` \(nhánh `bilingual` đã có\).

## 4. Sửa prompt KTD trong `services/geminiService.ts`

Sau dòng 551 \(`- Để chèn vào ô "Thực hiện" của Hoạt động X: ===NLS_HOẠT_ĐỘNG_X_THỰC_HIỆN===`\) bổ sung:

```plaintext
    - X là SỐ HOẠT ĐỘNG ĐÚNG NHƯ TIÊU ĐỀ trong giáo án gốc. Nếu giáo án đánh số 2 cấp (ví dụ "Hoạt động 2.1"), thay dấu chấm bằng gạch dưới: ===NLS_HOẠT_ĐỘNG_2_1_CHUYỂN_GIAO===, ===NLS_HOẠT_ĐỘNG_3_4_THỰC_HIỆN===.
    - Chỉ tạo marker cho hoạt động THỰC SỰ có bảng d) Tổ chức thực hiện với hàng "Chuyển giao" và "Thực hiện" trong giáo án gốc.
```

Trong `QUY TẮC BẮT BUỘC CHO CHẾ ĐỘ TOÁN KTD` \(dòng 563–572\) thêm quy tắc 9 :

```plaintext
    9. KHÔNG dùng LaTeX hay dấu $...$. Viết ký hiệu toán bằng Unicode thuần: √10, x² ≤ 0, Δ, ≠, ≥, π, ∈. Word không hiển thị LaTeX.
```

## 5. Kiểm tra sau khi sửa

Chạy lại với đúng file `1. TEST BÀI 1. MỆNH ĐỀ TUẦN 2,3 TIẾT 1 ĐẾN 4 - Copy.docx` và mở Console trình duyệt :

1. Mong đợi `XML Injection: 7/7 khối có vị trí; 0 khối chèn gần đúng; 0 khối xuống cuối tài liệu`. Mỗi marker KTD phải có dòng `[KTD] NLS_HOẠT_ĐỘNG_2_1_CHUYỂN_GIAO → ô nội dung của hàng "Chuyển giao"`.

2. Mở file `.docx` kết quả: các dòng đỏ nằm **bên trong** ô cột phải của hàng "Chuyển giao" và "Thực hiện" ở đúng hoạt động 2.1, 3.1, 3.4 ; không còn khối "NỘI DUNG AI BỔ SUNG CHƯA XÁC ĐỊNH ĐƯỢC VỊ TRÍ" ; `√10`, `x² ≤ 0`, `Δ` hiển thị thay cho `$...$`.

3. Bật chế độ song ngữ để xác nhận danh mục neo `DOCX_P_xxxx` không còn rỗng \(Lỗi A cũng làm hỏng phần này\).

4. Nếu một marker báo `chèn gần đúng (sau bảng)`: mở giáo án gốc, xem ô nhãn thực tế ghi gì \(ví dụ "Bước 1. Chuyển giao nhiệm vụ", "GV giao nhiệm vụ"\) và thêm chuỗi đó vào `cellLabelPatterns` ở mục 3.2.

## 6. Ghi chú kỹ thuật

- Lỗi A và B là lỗi độc lập với dữ liệu : bất kỳ giáo án nào cũng thất bại. Lỗi C và D chỉ lộ ra với giáo án đánh số hoạt động 2 cấp hoặc có nhiều bảng "Tổ chức thực hiện".

- Vẫn giữ cách chèn bằng offset chuỗi thay vì `DOMParser` + `XMLSerializer`: serializer của trình duyệt có thể sắp lại khai báo namespace và `mc:Ignorable`, khiến Word báo file hỏng với tài liệu có MathType/OLE.

- Hướng bền lâu dài \(chưa làm trong bản này\) : cấp cho Gemini danh mục neo `DOCX_P_xxxx` kèm ngữ cảnh ô bảng \(như đã làm cho song ngữ\) và yêu cầu trả `===NLS_CELL_DOCX_P_0058===`; injector chỉ cần chèn vào ô chứa đoạn đó, bỏ hẳn việc đoán tiêu đề và nhãn.