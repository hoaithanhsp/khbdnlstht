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
  tableCellStart: number;  // Vị trí <w:tc mở gần nhất
  tableRowStart: number;   // Vị trí <w:tr mở gần nhất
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
  const textRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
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
    const lastTableRowOpen = documentXml.lastIndexOf('<w:tr', start);
    const lastTableRowClose = documentXml.lastIndexOf('</w:tr>', start);
    const isInTable = lastTableCellOpen > lastTableCellClose;

    paragraphs.push({
      id: `DOCX_P_${String(paragraphIndex + 1).padStart(4, '0')}`,
      paragraphIndex,
      start,
      end: start + xml.length,
      xml,
      text: extractParagraphText(xml),
      inTable: isInTable,
      hasMathOrOle: /<(?:m:oMath|m:oMathPara|w:object|o:OLEObject)\b/.test(xml),
      tableCellStart: isInTable ? lastTableCellOpen : -1,
      tableRowStart: (lastTableRowOpen > lastTableRowClose) ? lastTableRowOpen : -1,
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
    if (!paragraph) continue;

    // KTD mode: khi tìm thấy match trong bảng, nhảy sang ô kế tiếp (cột nội dung)
    if (addition.findNextTableCell && paragraph.inTable) {
      const currentCellStart = paragraph.tableCellStart;
      const currentRowStart = paragraph.tableRowStart;

      // Tìm paragraph CUỐI CÙNG trong ô kế tiếp (cùng <w:tr>)
      // Ô kế tiếp = <w:tc> khác có cùng <w:tr>
      const nextCellParagraphs = paragraphs.filter((p) =>
        p.inTable &&
        p.tableRowStart === currentRowStart &&
        p.tableCellStart > currentCellStart &&
        p.text.length > 0
      );

      if (nextCellParagraphs.length > 0) {
        // Trả về paragraph CUỐI CÙNG trong ô nội dung → chèn vào cuối ô
        return nextCellParagraphs[nextCellParagraphs.length - 1];
      }
    }

    return paragraph;
  }

  return undefined;
};

export const injectAdditionsIntoDocx = async (
  originalArrayBuffer: ArrayBuffer,
  additions: DocxXmlAddition[]
): Promise<DocxInjectionResult> => {
  if (additions.length === 0) {
    throw new Error('AI không trả về khối nội dung hợp lệ để chèn vào giáo án gốc.');
  }

  const { zip, documentXml: originalDocumentXml } = await readDocumentXml(originalArrayBuffer);
  const paragraphs = getWordParagraphs(originalDocumentXml);
  const additionsByParagraph = new Map<number, string[]>();
  const fallbackAdditions: DocxXmlAddition[] = [];

  for (const addition of additions) {
    const paragraph = findParagraphForAddition(paragraphs, addition);

    if (!paragraph) {
      fallbackAdditions.push(addition);
      continue;
    }

    const current = additionsByParagraph.get(paragraph.paragraphIndex) || [];
    current.push(addition.contentXml);
    additionsByParagraph.set(paragraph.paragraphIndex, current);
  }

  let documentXml = originalDocumentXml;
  const targetParagraphs = [...additionsByParagraph.keys()]
    .map((paragraphIndex) => paragraphs[paragraphIndex])
    .filter(Boolean)
    .sort((left, right) => right.end - left.end);

  for (const paragraph of targetParagraphs) {
    const contentXml = additionsByParagraph.get(paragraph.paragraphIndex)?.join('') || '';
    documentXml = `${documentXml.slice(0, paragraph.end)}${contentXml}${documentXml.slice(paragraph.end)}`;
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
