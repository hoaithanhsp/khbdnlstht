import JSZip from 'jszip';
import type { DocxTextAnchor } from '../types';

const WORD_DOCUMENT_PATH = 'word/document.xml';
const WORD_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface WordParagraphMatch {
  id: string;
  paragraphIndex: number;
  start: number;
  end: number;
  xml: string;
  text: string;
  inTable: boolean;
  hasMathOrOle: boolean;
}

export interface DocxXmlAddition {
  marker: string;
  contentXml: string;
  searchPatterns?: string[];
  anchorId?: string;
  findNextTableCell?: boolean; // KTD mode: tìm ô bên phải (cột nội dung) trong cùng hàng bảng
}

export interface DocxInjectionResult {
  blob: Blob;
  insertedCount: number;
  fallbackMarkers: string[];
  originalParagraphCount: number;
}

const decodeXmlText = (value: string): string => {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(parseInt(decimal, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
};

const escapeXml = (value: string): string => {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

const normalizeText = (value: string): string => {
  return value
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[*_#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('vi-VN');
};

const extractParagraphText = (paragraphXml: string): string => {
  const textParts: string[] = [];
  const textRegex = /<w:t(?:\s[^>]*)?>([\\s\\S]*?)<\/w:t>/g;
  let textMatch: RegExpExecArray | null;

  while ((textMatch = textRegex.exec(paragraphXml)) !== null) {
    textParts.push(decodeXmlText(textMatch[1]));
  }

  return textParts.join('').replace(/\s+/g, ' ').trim();
};

const getWordParagraphs = (documentXml: string): WordParagraphMatch[] => {
  const paragraphs: WordParagraphMatch[] = [];
  const paragraphRegex = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
  let paragraphMatch: RegExpExecArray | null;
  let paragraphIndex = 0;

  while ((paragraphMatch = paragraphRegex.exec(documentXml)) !== null) {
    const start = paragraphMatch.index;
    const xml = paragraphMatch[0];
    const lastTableCellOpen = documentXml.lastIndexOf('<w:tc', start);
    const lastTableCellClose = documentXml.lastIndexOf('</w:tc>', start);

    paragraphs.push({
      id: `DOCX_P_${String(paragraphIndex + 1).padStart(4, '0')}`,
      paragraphIndex,
      start,
      end: start + xml.length,
      xml,
      text: extractParagraphText(xml),
      inTable: lastTableCellOpen > lastTableCellClose,
      hasMathOrOle: /<(?:m:oMath|m:oMathPara|w:object|o:OLEObject)\b/.test(xml),
    });

    paragraphIndex += 1;
  }

  return paragraphs;
};

const readDocumentXml = async (arrayBuffer: ArrayBuffer): Promise<{ zip: JSZip; documentXml: string }> => {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const documentXmlFile = zip.file(WORD_DOCUMENT_PATH);

  if (!documentXmlFile) {
    throw new Error('File DOCX không hợp lệ: thiếu word/document.xml.');
  }

  return {
    zip,
    documentXml: await documentXmlFile.async('string'),
  };
};

export const extractDocxTextAnchors = async (arrayBuffer: ArrayBuffer): Promise<DocxTextAnchor[]> => {
  const { documentXml } = await readDocumentXml(arrayBuffer);

  return getWordParagraphs(documentXml)
    .filter((paragraph) => paragraph.text.length > 0)
    .map(({ id, paragraphIndex, text, inTable, hasMathOrOle }) => ({
      id,
      paragraphIndex,
      text,
      inTable,
      hasMathOrOle,
    }));
};

/**
 * Tìm paragraph phù hợp cho nội dung bổ sung (dùng cho cách chèn thông thường).
 * KHÔNG xử lý findNextTableCell — logic đó nằm ở hàm riêng.
 */
const findParagraphForAddition = (
  paragraphs: WordParagraphMatch[],
  addition: DocxXmlAddition
): WordParagraphMatch | undefined => {
  if (addition.anchorId) {
    const anchorMatch = /^DOCX_P_(\d+)$/.exec(addition.anchorId);
    if (!anchorMatch) return undefined;
    return paragraphs[Number(anchorMatch[1]) - 1];
  }

  const normalizedPatterns = (addition.searchPatterns || [])
    .map(normalizeText)
    .filter(Boolean);

  for (const pattern of normalizedPatterns) {
    const paragraph = paragraphs.find((candidate) => normalizeText(candidate.text).includes(pattern));
    if (paragraph) return paragraph;
  }

  return undefined;
};

/**
 * KTD MODE: Dò cấu trúc XML bảng trực tiếp.
 * 
 * Chiến lược:
 * 1. Tìm paragraph chứa label (VD: "Chuyển giao") trong ô bên trái
 * 2. Từ vị trí label paragraph, tìm </w:tc> đóng ô label
 * 3. Tìm <w:tc tiếp theo (ô nội dung bên phải)
 * 4. Kiểm tra ô nội dung vẫn trong cùng <w:tr> (không có </w:tr> ở giữa)
 * 5. Tìm </w:tc> đóng ô nội dung
 * 6. Trả về vị trí chèn = ngay trước </w:tc> đóng ô nội dung
 * 
 * Kết quả: nội dung <w:p> mới nằm BÊN TRONG ô nội dung, cuối cùng trong ô.
 */
const findTableCellInsertionPoint = (
  documentXml: string,
  paragraphs: WordParagraphMatch[],
  addition: DocxXmlAddition
): number | undefined => {
  // Bước 1: Tìm paragraph chứa label
  const normalizedPatterns = (addition.searchPatterns || [])
    .map(normalizeText)
    .filter(Boolean);

  let labelParagraph: WordParagraphMatch | undefined;
  for (const pattern of normalizedPatterns) {
    // Chỉ tìm trong paragraphs thuộc bảng
    labelParagraph = paragraphs.find(
      (candidate) => candidate.inTable && normalizeText(candidate.text).includes(pattern)
    );
    if (labelParagraph) break;
  }

  if (!labelParagraph) {
    console.warn(`[KTD] Không tìm thấy label "${addition.searchPatterns?.[0]}" trong bảng.`);
    return undefined;
  }

  console.log(`[KTD] Tìm thấy label "${labelParagraph.text}" tại vị trí ${labelParagraph.start}`);

  // Bước 2: Từ cuối label paragraph, tìm </w:tc> (đóng ô label)
  const labelTcEnd = documentXml.indexOf('</w:tc>', labelParagraph.end);
  if (labelTcEnd < 0) {
    console.warn('[KTD] Không tìm thấy </w:tc> sau label paragraph.');
    return undefined;
  }

  // Bước 3: Tìm <w:tc tiếp theo (ô nội dung bên phải)
  const afterLabelTcEnd = labelTcEnd + '</w:tc>'.length;
  const contentTcStart = documentXml.indexOf('<w:tc', afterLabelTcEnd);
  if (contentTcStart < 0) {
    console.warn('[KTD] Không tìm thấy ô nội dung <w:tc> tiếp theo.');
    return undefined;
  }

  // Bước 4: Kiểm tra ô nội dung vẫn trong cùng <w:tr> (không bị nhảy sang hàng khác)
  const trEndBetween = documentXml.indexOf('</w:tr>', afterLabelTcEnd);
  if (trEndBetween >= 0 && trEndBetween < contentTcStart) {
    console.warn('[KTD] Ô nội dung nằm ở hàng khác — bỏ qua.');
    return undefined;
  }

  // Bước 5: Tìm </w:tc> đóng ô nội dung
  // Cần xử lý trường hợp ô nội dung có thể chứa bảng con (hiếm nhưng phải xét)
  // Đơn giản: đếm cặp <w:tc> / </w:tc> lồng nhau
  let depth = 1;
  let searchPos = contentTcStart + '<w:tc'.length;
  let contentTcEnd = -1;

  while (depth > 0 && searchPos < documentXml.length) {
    const nextOpen = documentXml.indexOf('<w:tc', searchPos);
    const nextClose = documentXml.indexOf('</w:tc>', searchPos);

    if (nextClose < 0) break; // Không tìm thấy đóng → lỗi XML

    if (nextOpen >= 0 && nextOpen < nextClose) {
      // Mở trước đóng → bảng con, tăng depth
      depth += 1;
      searchPos = nextOpen + '<w:tc'.length;
    } else {
      // Đóng trước mở → giảm depth
      depth -= 1;
      if (depth === 0) {
        contentTcEnd = nextClose;
      }
      searchPos = nextClose + '</w:tc>'.length;
    }
  }

  if (contentTcEnd < 0) {
    console.warn('[KTD] Không tìm thấy </w:tc> đóng ô nội dung.');
    return undefined;
  }

  console.log(`[KTD] Sẽ chèn nội dung tại vị trí ${contentTcEnd} (trước </w:tc> của ô nội dung).`);

  // Trả về vị trí chèn = ngay TRƯỚC </w:tc> đóng ô nội dung
  return contentTcEnd;
};

// Kiểu đại diện cho mỗi điểm chèn (hợp nhất cả 2 chiến lược)
interface InsertionPoint {
  position: number;   // Vị trí chèn trong XML
  contentXml: string;  // Nội dung XML cần chèn
  marker: string;      // Marker gốc (debug)
}

export const injectAdditionsIntoDocx = async (
  originalArrayBuffer: ArrayBuffer,
  additions: DocxXmlAddition[]
): Promise<DocxInjectionResult> => {
  if (additions.length === 0) {
    throw new Error('AI không trả về khối nội dung hợp lệ để chèn vào giáo án gốc.');
  }

  const { zip, documentXml: originalDocumentXml } = await readDocumentXml(originalArrayBuffer);
  const paragraphs = getWordParagraphs(originalDocumentXml);
  const fallbackAdditions: DocxXmlAddition[] = [];
  const insertionPoints: InsertionPoint[] = [];

  for (const addition of additions) {
    if (addition.findNextTableCell) {
      // ========== KTD MODE: Dò XML trực tiếp ==========
      const insertPos = findTableCellInsertionPoint(originalDocumentXml, paragraphs, addition);
      if (insertPos !== undefined) {
        insertionPoints.push({
          position: insertPos,
          contentXml: addition.contentXml,
          marker: addition.marker,
        });
      } else {
        fallbackAdditions.push(addition);
      }
    } else {
      // ========== CHẾ ĐỘ THƯỜNG: Chèn sau paragraph ==========
      const paragraph = findParagraphForAddition(paragraphs, addition);
      if (paragraph) {
        insertionPoints.push({
          position: paragraph.end,
          contentXml: addition.contentXml,
          marker: addition.marker,
        });
      } else {
        fallbackAdditions.push(addition);
      }
    }
  }

  // Gộp các insertion cùng position (nhiều marker cùng chèn vào 1 vị trí)
  const mergedInsertions = new Map<number, string>();
  for (const ip of insertionPoints) {
    const existing = mergedInsertions.get(ip.position) || '';
    mergedInsertions.set(ip.position, existing + ip.contentXml);
  }

  // Sắp xếp từ SAU → TRƯỚC (đảm bảo offset không bị lệch khi chèn)
  let documentXml = originalDocumentXml;
  const sortedPositions = [...mergedInsertions.keys()].sort((a, b) => b - a);

  for (const position of sortedPositions) {
    const contentXml = mergedInsertions.get(position) || '';
    documentXml = `${documentXml.slice(0, position)}${contentXml}${documentXml.slice(position)}`;
  }

  if (fallbackAdditions.length > 0) {
    const fallbackXml = [
      '<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="12" w:space="1" w:color="FF0000"/></w:pBdr></w:pPr></w:p>',
      '<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>NỘI DUNG AI BỔ SUNG CHƯA XÁC ĐỊNH ĐƯỢC VỊ TRÍ</w:t></w:r></w:p>',
      ...fallbackAdditions.flatMap((addition) => [
        `<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>[${escapeXml(addition.marker)}]</w:t></w:r></w:p>`,
        addition.contentXml,
      ]),
    ].join('');

    // Trong WordprocessingML, sectPr phải là phần tử cuối của w:body.
    const sectionPropertiesIndex = documentXml.lastIndexOf('<w:sectPr');
    const bodyEndIndex = documentXml.lastIndexOf('</w:body>');
    const fallbackIndex = sectionPropertiesIndex >= 0 ? sectionPropertiesIndex : bodyEndIndex;

    if (fallbackIndex < 0) {
      throw new Error('File DOCX không hợp lệ: thiếu thẻ đóng w:body.');
    }

    documentXml = `${documentXml.slice(0, fallbackIndex)}${fallbackXml}${documentXml.slice(fallbackIndex)}`;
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
    fallbackMarkers: fallbackAdditions.map((addition) => addition.marker),
    originalParagraphCount: paragraphs.length,
  };
};
