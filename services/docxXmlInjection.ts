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
  /** Phạm vi hoạt động và pattern đích cho marker Bước 1..4. */
  scopePatterns?: string[];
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
  const scope = addition.scopePatterns ? findActivityScope(paragraphs, addition.scopePatterns) : undefined;
  const from = scope?.start ?? 0;
  const to = scope?.end ?? Number.MAX_SAFE_INTEGER;
  const candidates = paragraphs.filter((p) => p.start >= from && p.start < to);

  // Marker Bước 1..4 có phạm vi hoạt động riêng; không được bắt lại tiêu đề hoạt động.
  for (const pattern of patterns) {
    const hit = candidates.find((p) => normalizeText(p.text).startsWith(pattern));
    if (hit) return hit;
  }
  for (const pattern of patterns) {
    const hit = candidates.find((p) => normalizeText(p.text).includes(pattern));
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

    // Giáo án không dùng bảng: vẫn chèn ngay sau đúng mục d) Tổ chức thực hiện.
    const organizationParagraph = paragraphs.find(
      (p) =>
        !p.inTable &&
        p.start >= from &&
        p.start < to &&
        /^(?:d[.)]?\s*)?tổ chức thực hiện\b/.test(normalizeText(p.text))
    );
    if (organizationParagraph) {
      console.warn(`[KTD] ${addition.marker}: không thấy ô bảng, chèn sau mục d) Tổ chức thực hiện.`);
      return { position: organizationParagraph.end, contentXml: addition.contentXml, exact: false };
    }

    // Có bảng nhưng không có nhãn phù hợp: chèn sau bảng đầu tiên trong phạm vi.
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
