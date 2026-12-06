import React, { useState } from 'react';
import { Download, CheckCircle, FileText, ChevronDown, ChevronUp, Square, Clock, Cpu } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  Packer,
  UnderlineType,
  Table,
  TableRow,
  TableCell,
  BorderStyle,
  WidthType,
  AlignmentType
} from 'docx';
import FileSaver from 'file-saver';
import { BilingualMode, OriginalDocxFile } from '../types';
import { injectAdditionsIntoDocx } from '../services/docxXmlInjection';
import { getTranslatableBilingualAnchors } from '../services/bilingualBatching';

interface ResultDisplayProps {
  result: string | null;
  loading: boolean;
  originalDocx?: OriginalDocxFile | null;
  progress?: number;
  progressText?: string;
  progressDetail?: string;
  activeModel?: string;
  elapsedSeconds?: number;
  fallbackNotice?: string | null;
  onCancel?: () => void;
  bilingualMode?: BilingualMode;
  includeMathKTD?: boolean;
}

// Interface cho các section NLS đã parse
interface NLSSection {
  prefix: 'NLS' | 'DC' | 'AI' | 'BI' | 'GDHN' | 'NLNN';
  marker: string;  // Ví dụ: "HOẠT_ĐỘNG_1", "MỤC_TIÊU"
  content: string;
  searchPatterns: string[]; // Các pattern để tìm trong file gốc
  cellLabelPatterns?: string[]; // KTD: nhãn ô cột trái
  scopePatterns?: string[]; // Phạm vi hoạt động cho marker Bước 1..4
  anchorId?: string;
  findNextTableCell?: boolean; // KTD: tìm ô nội dung bên phải
}

const ResultDisplay: React.FC<ResultDisplayProps> = ({
  result,
  loading,
  originalDocx,
  progress = 0,
  progressText = '',
  progressDetail = '',
  activeModel = '',
  elapsedSeconds = 0,
  fallbackNotice = null,
  onCancel,
  bilingualMode = 'none',
  includeMathKTD = false,
}) => {
  const [showPreview, setShowPreview] = useState(false);
  const [isGeneratingDoc, setIsGeneratingDoc] = useState(false);

  // Parse các khối bổ sung. BI_ dùng mã neo XML của đúng đoạn văn gốc.
  const parseAllNLSSections = (content: string): NLSSection[] => {
    const sections: NLSSection[] = [];

    const sectionRegex = /===(NLS|DC|AI|BI|GDHN|NLNN)_([^=]+)===([\s\S]*?)===END===/g;
    let match;

    while ((match = sectionRegex.exec(content)) !== null) {
      const prefix = match[1] as NLSSection['prefix'];
      const marker = match[2].trim();
      const sectionContent = match[3].trim();

      // Xác định search patterns dựa trên marker
      let searchPatterns: string[] = [];
      let cellLabelPatterns: string[] | undefined;
      let scopePatterns: string[] | undefined;

      if (prefix === 'BI') {
        sections.push({
          prefix,
          marker: `${prefix}_${marker}`,
          content: sectionContent,
          searchPatterns,
          anchorId: marker,
        });
        continue;
      }

      // ================== VIETNAMESE NLS MARKERS ==================
      if (prefix === 'NLS' || prefix === 'AI' || prefix === 'GDHN' || prefix === 'NLNN') {
        if (marker === 'MỤC_TIÊU') {
          // Chèn SAU "2. Về năng lực" và TRƯỚC "3. Về phẩm chất"
          // Cấu trúc: I.MỤC TIÊU > 1. Về kiến thức > 2. Về năng lực > (CHÈN Ở ĐÂY) > 3. Về phẩm chất
          searchPatterns = [
            // ƯU TIÊN 1: Tìm tiêu đề "2. Về năng lực"
            '2. Về năng lực', '2.Về năng lực', '2 Về năng lực',
            'Về năng lực', 'VỀ NĂNG LỰC',
            // ƯU TIÊN 2: Tìm "Năng lực chung" (thường là mục con cuối)
            'Năng lực chung', 'NĂNG LỰC CHUNG', 'năng lực chung',
            // ƯU TIÊN 3: Tìm các biến thể khác của mục năng lực
            '2. Năng lực', 'b) Năng lực', 'b. Năng lực',
            // Fallback
            'I. MỤC TIÊU', 'MỤC TIÊU'
          ];
        }
        else if (marker === 'THIẾT_BỊ_HỌC_LIỆU' || marker === 'PHIẾU_HỌC_TẬP') {
          searchPatterns = [
            'II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU', 'THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU',
            'Thiết bị dạy học và học liệu', '2. Thiết bị dạy học',
            'II. Thiết bị dạy học và học liệu', 'THIẾT BỊ DẠY HỌC', 'Học liệu'
          ];
        }
        else if (marker === 'RUBRIC_ĐÁNH_GIÁ' || marker === 'KIỂM_TRA_ĐÁNH_GIÁ' || marker === 'ĐÁNH_GIÁ' || marker === 'RUBRIC') {
          searchPatterns = [
            'IV. KIỂM TRA, ĐÁNH GIÁ', 'IV. ĐÁNH GIÁ', 'Kiểm tra, đánh giá',
            'ĐÁNH GIÁ', 'IV. KIỂM TRA', '4. Đánh giá', 'Đánh giá', 'Rubric'
          ];
        }
        else if (marker === 'KỊCH_BẢN_TRÒ_CHƠI' || marker === 'TRÒ_CHƠI') {
          searchPatterns = [
            'Hoạt động 1:', 'Hoạt động 1.', 'Hoạt động 1',
            'Khởi động', 'KHỞI ĐỘNG', 'Mở đầu', 'MỞ ĐẦU'
          ];
        }
        else if (marker === 'THÁCH_THỨC_AI' || marker === 'BÀI_TẬP_AI_PHẢN_BIỆN' || marker === 'AI_PHẢN_BIỆN' || marker === 'STEM') {
          searchPatterns = [
            'Vận dụng', 'VẬN DỤNG', 'Hoạt động vận dụng',
            'Hoạt động 4', 'Dự án', 'DỰ ÁN', 'Vận dụng mở rộng'
          ];
        }
        // Parse format: HOẠT_ĐỘNG_X hoặc HOẠT_ĐỘNG_X_VỊ_TRÍ
        else if (marker.startsWith('HOẠT_ĐỘNG_')) {
          // Chấp nhận Hoạt động 2, 2.1 và marker 2_1 (dấu gạch dưới thay dấu chấm).
          const rest = marker.replace('HOẠT_ĐỘNG_', '');
          const activityMatch = rest.match(/^(\d+(?:[._]\d+)*)(?:_(.+))?$/);
          const actNum = (activityMatch?.[1] ?? rest).replace(/_/g, '.');
          const subPart = activityMatch?.[2] ?? '';
          const parentNum = actNum.split('.')[0];

          // Dò chính xác hoạt động con trước; chỉ lùi về hoạt động cha khi tài liệu không đánh số con.
          const actPatterns = [
            `Hoạt động ${actNum}:`, `Hoạt động ${actNum}.`, `Hoạt động ${actNum} `,
            `**Hoạt động ${actNum}`, `HOẠT ĐỘNG ${actNum}`, `HĐ ${actNum}:`,
            `Hoạt động ${actNum}`, `HĐ${actNum}`, `hoạt động ${actNum}`,
            ...(actNum !== parentNum
              ? [`Hoạt động ${parentNum}:`, `Hoạt động ${parentNum}`, `HOẠT ĐỘNG ${parentNum}`]
              : []),
          ];

          // Ánh xạ VỊ_TRÍ sang search patterns linh hoạt
          if (subPart === 'NỘI_DUNG') {
            searchPatterns = [
              ...actPatterns,
              'b) Nội dung', 'b. Nội dung', 'Nội dung:', 'b)Nội dung',
              '* Nội dung', '- Nội dung', 'NỘI DUNG'
            ];
          } else if (subPart === 'SẢN_PHẨM') {
            searchPatterns = [
              ...actPatterns,
              'c) Sản phẩm', 'c. Sản phẩm', 'Sản phẩm:', 'c)Sản phẩm',
              '* Sản phẩm', '- Sản phẩm', 'SẢN PHẨM'
            ];
          } else if (subPart === 'TỔ_CHỨC') {
            searchPatterns = actPatterns;
            cellLabelPatterns = ['Chuyển giao', 'Thực hiện', 'Giao nhiệm vụ', 'GV giao nhiệm vụ'];
          } else if (subPart === 'MỤC_TIÊU_HĐ') {
            searchPatterns = [
              ...actPatterns,
              'a) Mục tiêu', 'a. Mục tiêu', 'Mục tiêu:', 'a)Mục tiêu',
              '* Mục tiêu', '- Mục tiêu'
            ];
          } else if (subPart === 'BƯỚC_1') {
            scopePatterns = actPatterns;
            searchPatterns = ['Bước 1:', 'Bước 1.', 'Bước 1 ', 'bước 1', 'Giao nhiệm vụ', 'Chuyển giao nhiệm vụ', 'Chuyển giao'];
          } else if (subPart === 'BƯỚC_2') {
            scopePatterns = actPatterns;
            searchPatterns = ['Bước 2:', 'Bước 2.', 'Bước 2 ', 'bước 2', 'Thực hiện nhiệm vụ', 'HS thực hiện'];
          } else if (subPart === 'BƯỚC_3') {
            scopePatterns = actPatterns;
            searchPatterns = ['Bước 3:', 'Bước 3.', 'Bước 3 ', 'bước 3', 'Báo cáo', 'Thảo luận', 'Trình bày', 'báo cáo, thảo luận'];
          } else if (subPart === 'BƯỚC_4' || subPart === 'KẾT_LUẬN') {
            scopePatterns = actPatterns;
            searchPatterns = ['Bước 4:', 'Bước 4.', 'Bước 4 ', 'bước 4', 'Kết luận', 'Nhận định', 'Đánh giá', 'kết luận, nhận định', 'Kết luận, nhận định'];
          } else if (subPart === 'CHUYỂN_GIAO') {
            searchPatterns = actPatterns;
            cellLabelPatterns = ['Chuyển giao', 'Giao nhiệm vụ'];
          } else if (subPart === 'THỰC_HIỆN') {
            searchPatterns = actPatterns;
            cellLabelPatterns = ['Thực hiện'];
          } else {
            // Fallback cho HOẠT_ĐỘNG_X chung (không có VỊ_TRÍ cụ thể)
            searchPatterns = actPatterns;
          }
        }
        // Backward compatibility với format cũ
        else if (marker === 'NỘI_DUNG') {
          searchPatterns = ['b) Nội dung', 'b. Nội dung', 'Nội dung:'];
        } else if (marker === 'BƯỚC_1') {
          searchPatterns = ['Bước 1:', 'Giao nhiệm vụ', 'Chuyển giao nhiệm vụ'];
        } else if (marker === 'BƯỚC_2') {
          searchPatterns = ['Bước 2:', 'Thực hiện nhiệm vụ', 'HS thực hiện'];
        } else if (marker === 'BƯỚC_3') {
          searchPatterns = ['Bước 3:', 'Báo cáo', 'Thảo luận'];
        } else if (marker === 'BƯỚC_4') {
          searchPatterns = ['Bước 4:', 'Kết luận', 'Nhận định'];
        } else if (marker === 'CỦNG_CỐ') {
          searchPatterns = ['Củng cố', 'Vận dụng'];
        }
      }
      // ================== ENGLISH DC MARKERS ==================
      else if (prefix === 'DC') {
        if (marker === 'OBJECTIVES') {
          // Insert DC Objectives AFTER "3. Attitudes" or "Competences" section in I. OBJECTIVES
          searchPatterns = [
            // Priority: find "Competences" or similar
            'Competences', 'competences', 'COMPETENCES',
            '2. Competences', 'competence',
            // Find "Attitudes" - usually after competences
            '3. Attitudes', 'Attitudes', 'attitudes', 'ATTITUDES',
            // Fallback - find general objectives section
            'I. OBJECTIVES', 'OBJECTIVES', 'I. Objectives',
            '1. Language knowledge', 'Language knowledge and skills'
          ];
        }
        // Parse WARM_UP sections
        else if (marker.startsWith('WARM_UP')) {
          const parts = marker.replace('WARM_UP_', '').split('_');
          const subPart = parts.join('_');

          const warmUpPatterns = [
            'A. Warm up', 'A.Warm up', 'Warm up:', 'WARM UP',
            'Warm up', 'warm up', 'Warm-up'
          ];

          if (subPart === 'ORGANIZATION' || subPart === '') {
            searchPatterns = [
              ...warmUpPatterns,
              'd) Organization', 'd. Organization', 'Organization:',
              "TEACHER'S ACTIVITIES", "STUDENTS' ACTIVITIES"
            ];
          } else if (subPart === 'CONTENT') {
            searchPatterns = [...warmUpPatterns, 'b) Content', 'b. Content', 'Content:'];
          } else if (subPart === 'OUTCOMES') {
            searchPatterns = [...warmUpPatterns, 'c) Outcomes', 'c. Outcomes', 'Outcomes:'];
          } else if (subPart === 'OBJECTIVE') {
            searchPatterns = [...warmUpPatterns, 'a) Objective', 'a. Objective', 'Objective:'];
          } else {
            searchPatterns = warmUpPatterns;
          }
        }
        // Parse ACTIVITY_X sections  
        else if (marker.startsWith('ACTIVITY_')) {
          const parts = marker.replace('ACTIVITY_', '').split('_');
          const actNum = parts[0]; // Activity number
          const subPart = parts.slice(1).join('_'); // POSITION: CONTENT, OUTCOMES, ORGANIZATION...

          // Search patterns for Activity X
          const actPatterns = [
            `Activity ${actNum}:`, `Activity ${actNum}.`, `Activity ${actNum} `,
            `**Activity ${actNum}`, `ACTIVITY ${actNum}`, `Activity${actNum}`,
            `Activity ${actNum}`, `activity ${actNum}`,
            // Also support "Presentation", "Practice", "Production" naming
            ...(actNum === '1' ? ['Presentation', 'presentation', 'PRESENTATION'] : []),
            ...(actNum === '2' ? ['Practice', 'practice', 'PRACTICE'] : []),
            ...(actNum === '3' ? ['Production', 'production', 'PRODUCTION'] : [])
          ];

          if (subPart === 'CONTENT') {
            searchPatterns = [
              ...actPatterns,
              'b) Content', 'b. Content', 'Content:', 'b)Content',
              '* Content', '- Content', 'CONTENT'
            ];
          } else if (subPart === 'OUTCOMES') {
            searchPatterns = [
              ...actPatterns,
              'c) Outcomes', 'c. Outcomes', 'Outcomes:', 'c)Outcomes',
              '* Outcomes', '- Outcomes', 'OUTCOMES'
            ];
          } else if (subPart === 'ORGANIZATION') {
            searchPatterns = [
              ...actPatterns,
              'd) Organization', 'd. Organization', 'd)Organization',
              'Organization:', 'd) Organization', 'd. Organization',
              '* Organization', 'ORGANIZATION',
              "TEACHER'S ACTIVITIES", "STUDENTS' ACTIVITIES"
            ];
          } else if (subPart === 'OBJECTIVE') {
            searchPatterns = [
              ...actPatterns,
              'a) Objective', 'a. Objective', 'Objective:', 'a)Objective',
              '* Objective', '- Objective'
            ];
          } else if (subPart === 'TEACHER_ACTIVITIES') {
            searchPatterns = [
              ...actPatterns,
              "TEACHER'S ACTIVITIES", "Teacher's Activities", "Teacher's activities"
            ];
          } else if (subPart === 'STUDENT_ACTIVITIES') {
            searchPatterns = [
              ...actPatterns,
              "STUDENTS' ACTIVITIES", "Students' Activities", "Students' activities"
            ];
          } else {
            // Fallback for ACTIVITY_X general (no specific POSITION)
            searchPatterns = actPatterns;
          }
        }
        // Parse CONSOLIDATION sections
        else if (marker.startsWith('CONSOLIDATION')) {
          const parts = marker.replace('CONSOLIDATION_', '').split('_');
          const subPart = parts.join('_');

          const consolidationPatterns = [
            'C. Consolidation', 'C.Consolidation', 'Consolidation:',
            'CONSOLIDATION', 'Consolidation', 'consolidation'
          ];

          if (subPart === 'ORGANIZATION' || subPart === '' || marker === 'CONSOLIDATION') {
            searchPatterns = [
              ...consolidationPatterns,
              'd) Organization', "TEACHER'S ACTIVITIES"
            ];
          } else {
            searchPatterns = consolidationPatterns;
          }
        }
        // Parse HOMEWORK sections
        else if (marker.startsWith('HOMEWORK')) {
          searchPatterns = [
            'D. Homework', 'D.Homework', 'Homework:',
            'HOMEWORK', 'Homework', 'homework'
          ];
        }
      }
      // ================== AI COMPETENCE MARKERS ==================
      else if (prefix === 'AI') {
        // Parse AI_HOẠT_ĐỘNG_X_VỊ_TRÍ markers
        if (marker.startsWith('HOẠT_ĐỘNG_')) {
          const parts = marker.replace('HOẠT_ĐỘNG_', '').split('_');
          const actNum = parts[0]; // Số hoạt động
          const subPart = parts.slice(1).join('_'); // VỊ_TRÍ: NỘI_DUNG, SẢN_PHẨM, TỔ_CHỨC

          // Tìm Hoạt động X trước
          const actPatterns = [
            `Hoạt động ${actNum}:`, `Hoạt động ${actNum}.`, `Hoạt động ${actNum} `,
            `**Hoạt động ${actNum}`, `HOẠT ĐỘNG ${actNum}`, `HĐ ${actNum}:`,
            `Hoạt động ${actNum}`, `HĐ${actNum}`, `hoạt động ${actNum}`
          ];

          if (subPart === 'NỘI_DUNG') {
            searchPatterns = [
              ...actPatterns,
              'b) Nội dung', 'b. Nội dung', 'Nội dung:', 'b)Nội dung',
              '* Nội dung', '- Nội dung', 'NỘI DUNG'
            ];
          } else if (subPart === 'SẢN_PHẨM') {
            searchPatterns = [
              ...actPatterns,
              'c) Sản phẩm', 'c. Sản phẩm', 'Sản phẩm:', 'c)Sản phẩm',
              '* Sản phẩm', '- Sản phẩm', 'SẢN PHẨM'
            ];
          } else if (subPart === 'TỔ_CHỨC') {
            searchPatterns = [
              ...actPatterns,
              'd) Tổ chức thực hiện', 'd. Tổ chức thực hiện', 'd)Tổ chức',
              'Tổ chức thực hiện', 'd) Tổ chức', 'd. Tổ chức',
              '* Tổ chức', 'TỔ CHỨC THỰC HIỆN'
            ];
          } else if (subPart === 'MỤC_TIÊU_HĐ') {
            searchPatterns = [
              ...actPatterns,
              'a) Mục tiêu', 'a. Mục tiêu', 'Mục tiêu:', 'a)Mục tiêu',
              '* Mục tiêu', '- Mục tiêu'
            ];
          } else {
            // Fallback cho AI_HOẠT_ĐỘNG_X chung
            searchPatterns = actPatterns;
          }
        }
      }

      sections.push({
        prefix,
        marker: `${prefix}_${marker}`,
        content: sectionContent,
        searchPatterns,
        cellLabelPatterns,
        scopePatterns,
        findNextTableCell: Boolean(cellLabelPatterns),
      });
    }

    return sections;
  };

  // Helper: Tạo Table
  const createTableFromMarkdown = (tableLines: string[]): Table | null => {
    try {
      const validLines = tableLines.filter(line => !line.match(/^\|?\s*[-:]+[-|\s:]*\|?\s*$/));
      const rows = validLines.map(line => {
        const cells = line.split('|');
        if (line.trim().startsWith('|')) cells.shift();
        if (line.trim().endsWith('|')) cells.pop();
        return new TableRow({
          children: cells.map(cellContent => new TableCell({
            children: [new Paragraph({ children: parseTextWithFormatting(cellContent.trim()) })],
            borders: {
              top: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
              bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
              left: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
              right: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
            },
            width: { size: 100 / cells.length, type: WidthType.PERCENTAGE }
          }))
        });
      });
      return new Table({ rows: rows, width: { size: 100, type: WidthType.PERCENTAGE } });
    } catch (e) {
      return null;
    }
  };

  // Helper: Parse text - HỖ TRỢ MÀU ĐỎ, MÀU XANH LAM VÀ MÀU TÍM
  const parseTextWithFormatting = (text: string): TextRun[] => {
    const parts = text.split(/(\*\*.*?\*\*|\*.*?\*|<u>.*?<\/u>|<red>.*?<\/red>|<blue>.*?<\/blue>|<purple>.*?<\/purple>|<green>.*?<\/green>)/g);
    return parts.map(part => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return new TextRun({ text: part.slice(2, -2), bold: true });
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return new TextRun({ text: part.slice(1, -1), italics: true });
      }
      if (part.startsWith('<u>') && part.endsWith('</u>')) {
        return new TextRun({ text: part.replace(/<\/?u>/g, ''), underline: { type: UnderlineType.SINGLE } });
      }
      if (part.startsWith('<red>') && part.endsWith('</red>')) {
        return new TextRun({ text: part.replace(/<\/?red>/g, ''), color: "FF0000", font: includeMathKTD ? "Times New Roman" : undefined });
      }
      if (part.startsWith('<blue>') && part.endsWith('</blue>')) {
        return new TextRun({ text: part.replace(/<\/?blue>/g, ''), color: "0066CC" });
      }
      if (part.startsWith('<purple>') && part.endsWith('</purple>')) {
        return new TextRun({ text: part.replace(/<\/?purple>/g, ''), color: "7C3AED" });
      }
      if (part.startsWith('<green>') && part.endsWith('</green>')) {
        return new TextRun({ text: part.replace(/<\/?green>/g, ''), color: "16A34A" });
      }
      return new TextRun({ text: part });
    });
  };

  // Escape XML
  const escapeXml = (text: string): string => {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  };

  // Chỉ tạo các paragraph mới; tuyệt đối không tái dựng paragraph/bảng cũ.
  const convertMarkdownToWordXml = (markdown: string, mode: 'addition' | 'bilingual' = 'addition'): string => {
    const lines = markdown.split('\n');
    let xml = '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Bỏ qua các dòng thông báo/hướng dẫn
      if (trimmed.startsWith('[Chèn') || trimmed.startsWith('(Chèn') ||
        trimmed.startsWith('[chèn') || trimmed.startsWith('(chèn') ||
        trimmed.startsWith('(tiếp tục') || trimmed.startsWith('[tiếp tục') ||
        trimmed.startsWith('...') || trimmed.startsWith('===')) {
        continue;
      }

      let processedLine = trimmed;

      // Loại bỏ "* Tích hợp NLS:" hoặc "Tích hợp NLS:"
      processedLine = processedLine.replace(/^\*?\s*Tích hợp NLS:\s*/i, '- ');

      // Giữ nguyên chú thích mã năng lực ngay sau hành động trong mọi chế độ.

      // Loại bỏ thẻ <u> và </u>
      processedLine = processedLine.replace(/<\/?u>/g, '');

      let isRedContent = trimmed.includes('<red>') || trimmed.includes('</red>');
      let isBlueContent = trimmed.includes('<blue>') || trimmed.includes('</blue>');
      let isPurpleContent = trimmed.includes('<purple>') || trimmed.includes('</purple>');
      let isGreenContent = trimmed.includes('<green>') || trimmed.includes('</green>');
      processedLine = processedLine.replace(/<\/?red>/g, '');
      processedLine = processedLine.replace(/<\/?blue>/g, '');
      processedLine = processedLine.replace(/<\/?purple>/g, '');
      processedLine = processedLine.replace(/<\/?green>/g, '');
      processedLine = processedLine.replace(/\*\*(.*?)\*\*/g, '$1');
      processedLine = processedLine.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1');

      const content = escapeXml(processedLine);

      if (mode === 'bilingual') {
        xml += `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="475569"/></w:rPr><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
      } else if (isPurpleContent) {
        xml += `<w:p><w:r><w:rPr><w:color w:val="7C3AED"/></w:rPr><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
      } else if (isGreenContent) {
        xml += `<w:p><w:r><w:rPr><w:color w:val="16A34A"/></w:rPr><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
      } else if (isBlueContent) {
        xml += `<w:p><w:r><w:rPr><w:color w:val="0066CC"/></w:rPr><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
      } else if (isRedContent) {
        xml += `<w:p><w:r><w:rPr><w:color w:val="FF0000"/>${includeMathKTD ? '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' : ''}</w:rPr><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
      } else {
        xml += `<w:p><w:r><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
      }
    }

    return xml;
  };

  // XML Injection: giải nén DOCX gốc, chỉ sửa word/document.xml rồi đóng gói lại.
  const injectContentToDocx = async (
    originalArrayBuffer: ArrayBuffer,
    aiResult: string
  ): Promise<Blob> => {
    const sections = parseAllNLSSections(aiResult);
    const injectionResult = await injectAdditionsIntoDocx(
      originalArrayBuffer,
      sections.map((section) => ({
        marker: section.marker,
        anchorId: section.anchorId,
        searchPatterns: section.searchPatterns,
        findNextTableCell: section.findNextTableCell,
        cellLabelPatterns: section.cellLabelPatterns,
        scopePatterns: section.scopePatterns,
        contentXml: convertMarkdownToWordXml(
          section.content,
          section.prefix === 'BI' ? 'bilingual' : 'addition'
        ),
      }))
    );

    console.log(
      `XML Injection: ${injectionResult.insertedCount}/${sections.length} khối có vị trí; ` +
      `${injectionResult.approximateMarkers.length} khối chèn gần đúng; ` +
      `${injectionResult.fallbackMarkers.length} khối chuyển xuống cuối tài liệu.`
    );
    if (injectionResult.approximateMarkers.length > 0) {
      console.warn('KTD markers chèn gần đúng:', injectionResult.approximateMarkers);
    }
    if (injectionResult.fallbackMarkers.length > 0) {
      console.warn('Fallback markers:', injectionResult.fallbackMarkers);
    }
    // Log KTD sections cho debug
    const ktdSections = sections.filter(s => s.findNextTableCell);
    if (ktdSections.length > 0) {
      console.log(`KTD: ${ktdSections.length} section(s) dùng findNextTableCell:`, ktdSections.map(s => s.marker));
    }
    return injectionResult.blob;
  };

  // Fallback: Tạo file DOCX mới
  const createNewDocx = async (content: string): Promise<Blob> => {
    const lines = content.split('\n');
    const children: (Paragraph | Table)[] = [];
    let tableBuffer: string[] = [];
    let inTable = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trimEnd();
      const trimmed = line.trim();

      if (trimmed.startsWith('|')) {
        inTable = true;
        tableBuffer.push(line);
        continue;
      } else if (inTable) {
        if (tableBuffer.length > 0) {
          const tableNode = createTableFromMarkdown(tableBuffer);
          if (tableNode) {
            children.push(tableNode);
            children.push(new Paragraph({ text: "" }));
          }
          tableBuffer = [];
        }
        inTable = false;
      }

      if (!trimmed || (trimmed.startsWith('===') && trimmed.endsWith('==='))) continue;

      if (trimmed.startsWith('## ')) {
        children.push(new Paragraph({
          children: parseTextWithFormatting(trimmed.replace('## ', '')),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 200, after: 100 }
        }));
      } else if (trimmed.startsWith('### ')) {
        children.push(new Paragraph({
          children: parseTextWithFormatting(trimmed.replace('### ', '')),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 150, after: 50 }
        }));
      } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        children.push(new Paragraph({
          children: parseTextWithFormatting(trimmed.substring(2)),
          bullet: { level: 0 }
        }));
      } else {
        children.push(new Paragraph({
          children: parseTextWithFormatting(trimmed),
          spacing: { after: 100 },
          alignment: AlignmentType.JUSTIFIED
        }));
      }
    }

    if (tableBuffer.length > 0) {
      const tableNode = createTableFromMarkdown(tableBuffer);
      if (tableNode) children.push(tableNode);
    }

    const doc = new Document({
      sections: [{ properties: {}, children: children }],
    });

    return await Packer.toBlob(doc);
  };

  // Hàm chính xuất file DOCX
  const generateDocx = async () => {
    if (!result) return;
    setIsGeneratingDoc(true);

    try {
      if (bilingualMode === 'full' && originalDocx) {
        const expectedAnchors = getTranslatableBilingualAnchors(originalDocx.anchors);
        const translatedAnchorIds = new Set(
          parseAllNLSSections(result)
            .filter((section) => section.prefix === 'BI' && section.anchorId)
            .map((section) => section.anchorId as string)
        );
        const missingAnchors = expectedAnchors.filter(
          (anchor) => !translatedAnchorIds.has(anchor.id)
        );

        if (missingAnchors.length > 0) {
          throw new Error(
            `Bản song ngữ chưa đủ ${missingAnchors.length} đoạn (ví dụ ${missingAnchors[0].id}). ` +
            'Ứng dụng không xuất file thiếu; vui lòng tạo lại.'
          );
        }
      }

      let blob: Blob;
      let fileName: string;

      if (originalDocx?.arrayBuffer) {
        console.log('XML Injection: giữ nguyên DOCX gốc và chỉ chèn nội dung mới...');
        blob = await injectContentToDocx(originalDocx.arrayBuffer, result);
        const suffix = bilingualMode === 'full'
          ? '_NLS_Song_ngu_toan_bo.docx'
          : bilingualMode === 'partial'
            ? '_NLS_Song_ngu_mot_phan.docx'
            : '_NLS.docx';
        fileName = originalDocx.fileName.replace(/\.docx$/i, suffix);
      } else {
        console.log('Tạo file DOCX mới...');
        blob = await createNewDocx(result);
        const baseName = originalDocx?.fileName.replace(/\.docx$/i, '') || 'Giao_an_NLS';
        const suffix = bilingualMode === 'full'
          ? '_NLS_Song_ngu_toan_bo.docx'
          : bilingualMode === 'partial'
            ? '_NLS_Song_ngu_mot_phan.docx'
            : '.docx';
        fileName = `${baseName}${suffix}`;
      }

      FileSaver.saveAs(blob, fileName);
    } catch (error) {
      console.error("Lỗi tạo file docx:", error);
      const errorMessage = error instanceof Error ? error.message : '';
      if (errorMessage.startsWith('Bản song ngữ chưa đủ')) {
        alert(errorMessage);
      } else {
        alert("Không thể tạo file .docx. Hệ thống sẽ tải về file văn bản thô.");
        handleDownloadTxt();
      }
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!result) return;
    const blob = new Blob([result], { type: 'text/plain' });
    const suffix = bilingualMode === 'full'
      ? '_Song_ngu_toan_bo.txt'
      : bilingualMode === 'partial'
        ? '_Song_ngu_mot_phan.txt'
        : '.txt';
    FileSaver.saveAs(blob, `Giao_an_NLS${suffix}`);
  };

  if (loading) {
    const minutes = Math.floor(elapsedSeconds / 60);
    const seconds = elapsedSeconds % 60;
    const formattedElapsed = minutes > 0 ? `${minutes}p ${String(seconds).padStart(2, '0')}s` : `${seconds}s`;

    return (
      <div className="bg-white p-8 rounded-xl shadow-sm border border-blue-100 flex flex-col items-center justify-center min-h-[320px]">
        {/* Progress Circle */}
        <div className="relative w-24 h-24 mb-5">
          <svg className="w-full h-full transform -rotate-90">
            <circle
              cx="48" cy="48" r="40"
              stroke="#e2e8f0" strokeWidth="8" fill="none"
            />
            <circle
              cx="48" cy="48" r="40"
              stroke="#3b82f6" strokeWidth="8" fill="none"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 40}`}
              strokeDashoffset={`${2 * Math.PI * 40 * (1 - progress / 100)}`}
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-2xl font-bold text-blue-600">{progress}%</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full max-w-md mb-4">
          <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Status Text */}
        <h3 className="text-lg font-semibold text-blue-900 text-center">
          {progressText || 'Đang xử lý...'}
        </h3>
        {progressDetail && (
          <p className="text-slate-600 mt-1.5 text-sm text-center max-w-lg">
            {progressDetail}
          </p>
        )}

        {/* Live telemetry: active model + elapsed timer */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600">
          {activeModel && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 font-medium text-blue-800">
              <Cpu size={13} className="text-blue-600" />
              <span>{activeModel}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-3 py-1 font-medium text-slate-700">
            <Clock size={13} className="text-slate-500" />
            <span>Đã chạy: {formattedElapsed}</span>
          </span>
        </div>

        {/* Fallback / Rotation notice shown right inside the loading panel */}
        {fallbackNotice && (
          <div
            className="mt-4 w-full max-w-lg bg-amber-50 border border-amber-300 text-amber-800 px-4 py-2.5 rounded-lg text-xs sm:text-sm text-center"
            role="status"
          >
            <span className="font-semibold">Tự động chuyển đổi:</span> {fallbackNotice}
          </div>
        )}

        <div className="mt-5 flex flex-col items-center gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs sm:text-sm font-semibold text-red-700 hover:bg-red-100 transition-colors"
            >
              <Square size={13} className="fill-current" />
              <span>Dừng xử lý</span>
            </button>
          )}
          <p className="text-xs text-amber-600 font-medium text-center">
            💡 Vui lòng giữ trang này mở — hệ thống tự động chuyển model nếu máy chủ AI phản hồi chậm
          </p>
        </div>
      </div>
    );
  }

  if (!result) return null;

  const components = {
    red: ({ children }: { children: React.ReactNode }) => (
      <span style={{ color: 'red' }}>{children}</span>
    ),
    blue: ({ children }: { children: React.ReactNode }) => (
      <span style={{ color: '#0066CC' }}>{children}</span>
    ),
    purple: ({ children }: { children: React.ReactNode }) => (
      <span style={{ color: '#7C3AED' }}>{children}</span>
    ),
    green: ({ children }: { children: React.ReactNode }) => (
      <span style={{ color: '#16A34A' }}>{children}</span>
    ),
  };

  // Đếm số section NLS
  const sections = parseAllNLSSections(result);
  const bilingualSectionCount = sections.filter((section) => section.prefix === 'BI').length;
  const fullBilingualExpectedCount = originalDocx
    ? getTranslatableBilingualAnchors(originalDocx.anchors).length
    : bilingualSectionCount;

  // Hiển thị nội dung preview - hỗ trợ tất cả các markers linh hoạt (Vietnamese + English)
  const getCleanResultForPreview = (content: string): string => {
    return content
      // ================== VIETNAMESE NLS MARKERS ==================
      .replace(/===NLS_MỤC_TIÊU===/g, '\n**📌 MỤC TIÊU NĂNG LỰC SỐ:**\n')
      .replace(/===(?:NLS_RUBRIC_ĐÁNH_GIÁ|NLS_KIỂM_TRA_ĐÁNH_GIÁ)===/g, '\n**📊 KIỂM TRA, ĐÁNH GIÁ & RUBRIC NLS (MỤC IV):**\n')
      .replace(/===NLS_PHIẾU_HỌC_TẬP===/g, '\n**📄 PHIẾU HỌC TẬP & HỌC LIỆU TƯƠNG TÁC SỐ:**\n')
      .replace(/===NLS_KỊCH_BẢN_TRÒ_CHƠI===/g, '\n**🎮 KỊCH BẢN TRÒ CHƠI SỐ KHỞI ĐỘNG:**\n')
      .replace(/===(?:NLS_THÁCH_THỨC_AI|NLS_BÀI_TẬP_AI_PHẢN_BIỆN)===/g, '\n**🤖 THÁCH THỨC AI PHẢN BIỆN & STEM:**\n')
      // Markers với VỊ_TRÍ đầy đủ: HOẠT_ĐỘNG_X_VỊ_TRÍ (hỗ trợ cả hoạt động 2 cấp như 2_1)
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_CHUYỂN_GIAO===/g, '\n**📌 HOẠT ĐỘNG $1 - CHUYỂN GIAO NHIỆM VỤ (NLS):**\n')
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_THỰC_HIỆN===/g, '\n**📌 HOẠT ĐỘNG $1 - THỰC HIỆN NHIỆM VỤ (NLS):**\n')
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_NỘI_DUNG===/g, '\n**📌 HOẠT ĐỘNG $1 - NỘI DUNG NLS:**\n')
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_SẢN_PHẨM===/g, '\n**📌 HOẠT ĐỘNG $1 - SẢN PHẨM NLS:**\n')
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_TỔ_CHỨC===/g, '\n**📌 HOẠT ĐỘNG $1 - TỔ CHỨC NLS:**\n')
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_MỤC_TIÊU_HĐ===/g, '\n**📌 HOẠT ĐỘNG $1 - MỤC TIÊU NLS:**\n')
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_BƯỚC_(\d+)===/g, '\n**📌 HOẠT ĐỘNG $1 - BƯỚC $2 NLS:**\n')
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)_KẾT_LUẬN===/g, '\n**📌 HOẠT ĐỘNG $1 - KẾT LUẬN NLS:**\n')
      // Fallback cho markers đơn giản: HOẠT_ĐỘNG_X
      .replace(/===NLS_HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)===/g, '\n**📌 HOẠT ĐỘNG $1 - NLS:**\n')
      .replace(/===NLS_CỦNG_CỐ===/g, '\n**📌 CỦNG CỐ - TÍCH HỢP NLS:**\n')

      // ================== ENGLISH DC MARKERS ==================
      .replace(/===DC_OBJECTIVES===/g, '\n**📌 DIGITAL COMPETENCE OBJECTIVES:**\n')
      // WARM UP markers
      .replace(/===DC_WARM_UP_ORGANIZATION===/g, '\n**📌 WARM UP - DC ORGANIZATION:**\n')
      .replace(/===DC_WARM_UP_CONTENT===/g, '\n**📌 WARM UP - DC CONTENT:**\n')
      .replace(/===DC_WARM_UP_OUTCOMES===/g, '\n**📌 WARM UP - DC OUTCOMES:**\n')
      .replace(/===DC_WARM_UP_OBJECTIVE===/g, '\n**📌 WARM UP - DC OBJECTIVE:**\n')
      .replace(/===DC_WARM_UP===/g, '\n**📌 WARM UP - DC:**\n')
      // ACTIVITY markers với POSITION đầy đủ
      .replace(/===DC_ACTIVITY_(\d+)_CONTENT===/g, '\n**📌 ACTIVITY $1 - DC CONTENT:**\n')
      .replace(/===DC_ACTIVITY_(\d+)_OUTCOMES===/g, '\n**📌 ACTIVITY $1 - DC OUTCOMES:**\n')
      .replace(/===DC_ACTIVITY_(\d+)_ORGANIZATION===/g, '\n**📌 ACTIVITY $1 - DC ORGANIZATION:**\n')
      .replace(/===DC_ACTIVITY_(\d+)_OBJECTIVE===/g, '\n**📌 ACTIVITY $1 - DC OBJECTIVE:**\n')
      .replace(/===DC_ACTIVITY_(\d+)_TEACHER_ACTIVITIES===/g, '\n**📌 ACTIVITY $1 - TEACHER DC:**\n')
      .replace(/===DC_ACTIVITY_(\d+)_STUDENT_ACTIVITIES===/g, '\n**📌 ACTIVITY $1 - STUDENT DC:**\n')
      // Fallback cho ACTIVITY_X đơn giản
      .replace(/===DC_ACTIVITY_(\d+)===/g, '\n**📌 ACTIVITY $1 - DC:**\n')
      // CONSOLIDATION markers
      .replace(/===DC_CONSOLIDATION_ORGANIZATION===/g, '\n**📌 CONSOLIDATION - DC:**\n')
      .replace(/===DC_CONSOLIDATION===/g, '\n**📌 CONSOLIDATION - DC:**\n')
      // HOMEWORK markers
      .replace(/===DC_HOMEWORK===/g, '\n**📌 HOMEWORK - DC:**\n')

      // ================== AI COMPETENCE MARKERS ==================
      .replace(/===AI_HOẠT_ĐỘNG_(\d+)_NỘI_DUNG===/g, '\n**🤖 HOẠT ĐỘNG $1 - NĂNG LỰC AI (NỘI DUNG):**\n')
      .replace(/===AI_HOẠT_ĐỘNG_(\d+)_SẢN_PHẨM===/g, '\n**🤖 HOẠT ĐỘNG $1 - NĂNG LỰC AI (SẢN PHẨM):**\n')
      .replace(/===AI_HOẠT_ĐỘNG_(\d+)_TỔ_CHỨC===/g, '\n**🤖 HOẠT ĐỘNG $1 - NĂNG LỰC AI (TỔ CHỨC):**\n')
      .replace(/===AI_HOẠT_ĐỘNG_(\d+)_MỤC_TIÊU_HĐ===/g, '\n**🤖 HOẠT ĐỘNG $1 - NĂNG LỰC AI (MỤC TIÊU):**\n')
      // Fallback cho AI_HOẠT_ĐỘNG_X đơn giản
      .replace(/===AI_HOẠT_ĐỘNG_(\d+)===/g, '\n**🤖 HOẠT ĐỘNG $1 - NĂNG LỰC AI:**\n')

      // ================== GDHN (GIÁO DỤC HÒA NHẬP) MARKERS ==================
      .replace(/===GDHN_MỤC_TIÊU===/g, '\n**♿️ GIÁO DỤC HÒA NHẬP - MỤC TIÊU:**\n')
      .replace(/===GDHN_THIẾT_BỊ_HỌC_LIỆU===/g, '\n**♿️ GIÁO DỤC HÒA NHẬP - THIẾT BỊ DẠY HỌC & HỌC LIỆU:**\n')
      .replace(/===GDHN_HOẠT_ĐỘNG_(\d+)_NỘI_DUNG===/g, '\n**♿️ HOẠT ĐỘNG $1 - GIÁO DỤC HÒA NHẬP (NỘI DUNG):**\n')
      .replace(/===GDHN_HOẠT_ĐỘNG_(\d+)_SẢN_PHẨM===/g, '\n**♿️ HOẠT ĐỘNG $1 - GIÁO DỤC HÒA NHẬP (SẢN PHẨM):**\n')
      .replace(/===GDHN_HOẠT_ĐỘNG_(\d+)_TỔ_CHỨC===/g, '\n**♿️ HOẠT ĐỘNG $1 - GIÁO DỤC HÒA NHẬP (TỔ CHỨC THỰC HIỆN):**\n')
      .replace(/===GDHN_HOẠT_ĐỘNG_(\d+)_MỤC_TIÊU_HĐ===/g, '\n**♿️ HOẠT ĐỘNG $1 - GIÁO DỤC HÒA NHẬP (MỤC TIÊU):**\n')
      .replace(/===GDHN_HOẠT_ĐỘNG_(\d+)===/g, '\n**♿️ HOẠT ĐỘNG $1 - GIÁO DỤC HÒA NHẬP:**\n')
      .replace(/===NLNN_MỤC_TIÊU===/g, '\n**🌐 MỤC TIÊU NĂNG LỰC NGOẠI NGỮ:**\n')
      .replace(/===NLNN_HOẠT_ĐỘNG_(\d+)_TỔ_CHỨC===/g, '\n**🌐 HOẠT ĐỘNG $1 - NĂNG LỰC NGOẠI NGỮ (TỔ CHỨC):**\n')
      .replace(/===NLNN_HOẠT_ĐỘNG_(\d+)===/g, '\n**🌐 HOẠT ĐỘNG $1 - NĂNG LỰC NGOẠI NGỮ:**\n')

      // ================== BILINGUAL XML ANCHORS ==================
      .replace(/===BI_(DOCX_P_\d+)===/g, '\n**🌐 BẢN DỊCH TIẾNG ANH ($1):**\n')

      .replace(/===END===/g, '\n---\n');
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-blue-200 overflow-hidden animate-fade-in-up">
      <div className="bg-blue-50 px-6 py-8 flex flex-col items-center justify-center text-center space-y-4">
        <div className="p-4 bg-green-100 rounded-full">
          <CheckCircle className="text-green-600" size={40} />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-blue-900">
            {bilingualMode === 'none' ? 'Phân tích giáo án thành công!' : 'Tạo giáo án song ngữ thành công!'}
          </h2>
          <p className="text-slate-600 mt-2 max-w-lg mx-auto">
            {bilingualMode === 'none' ? (
              <>Đã tạo <strong>{sections.length} phần</strong> nội dung NLS để chèn vào giáo án.</>
            ) : bilingualMode === 'full' ? (
              <>Đã tạo bản dịch cho <strong>{bilingualSectionCount}/{fullBilingualExpectedCount} đoạn có nội dung</strong>, bao gồm toàn bộ phần Tiến trình dạy học.</>
            ) : (
              <>Đã tạo <strong>{bilingualSectionCount} đoạn</strong> tiếng Anh để chèn vào phần được chọn trong giáo án gốc.</>
            )}
            {result.includes("(Nội dung trích xuất nguyên văn từ PPCT)") && (
              <span className="block text-green-700 font-medium mt-1 text-sm bg-green-100 p-2 rounded">
                ✓ Đã áp dụng CHÍNH XÁC năng lực số từ PPCT.
              </span>
            )}
          </p>
          {originalDocx && (
            <p className="text-green-600 font-medium mt-2 text-sm bg-green-50 p-2 rounded">
              ✓ XML Injection: giữ nguyên <strong>bảng biểu, MathType/OLE, hình ảnh và cấu trúc</strong>; chỉ chèn nội dung mới
            </p>
          )}
          <p className="text-red-600 font-medium mt-2 text-sm bg-red-50 p-2 rounded">
            📌 Nội dung NLS: <span style={{ color: 'red' }}>màu đỏ{includeMathKTD && ' (Times New Roman — Toán KTD)'}</span> {result.includes('<blue>') && (<>• Năng lực AI: <span style={{ color: '#0066CC' }}>màu xanh lam</span></>)} • Phân bố vào: {includeMathKTD ? 'Cột phải bảng d) Tổ chức thực hiện' : 'Mục tiêu + Các Hoạt động'}
          </p>
          {bilingualMode !== 'none' && (
            <p className="text-emerald-700 font-medium mt-2 text-sm bg-emerald-50 p-2 rounded">
              🌐 Bản tiếng Anh được đặt ngay sau nội dung tiếng Việt và giữ nguyên công thức, mã năng lực, đơn vị đo.
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-4 mt-6 w-full max-w-md">
          <button
            onClick={generateDocx}
            disabled={isGeneratingDoc}
            className="flex-1 flex items-center justify-center space-x-2 px-6 py-4 bg-blue-600 text-white rounded-xl text-lg font-bold hover:bg-blue-700 transition-all shadow-md transform hover:-translate-y-1"
          >
            {isGeneratingDoc ? (
              <span className="animate-pulse">Đang tạo file...</span>
            ) : (
              <>
                <Download size={24} />
                <span>Tải về .docx</span>
              </>
            )}
          </button>
          <button
            onClick={handleDownloadTxt}
            className="flex-none flex items-center justify-center px-4 py-4 bg-white text-slate-600 rounded-xl font-medium border border-slate-300 hover:bg-slate-50 transition-colors"
            title="Tải bản text dự phòng"
          >
            <FileText size={24} />
          </button>
        </div>

        <button
          onClick={() => setShowPreview(!showPreview)}
          className="flex items-center text-blue-600 text-sm font-medium hover:underline mt-4"
        >
          {showPreview ? (
            <>Thu gọn xem trước <ChevronUp size={16} className="ml-1" /></>
          ) : (
            <>Xem trước nội dung{bilingualMode === 'none' ? ` (${sections.length} phần)` : ' song ngữ'} <ChevronDown size={16} className="ml-1" /></>
          )}
        </button>
      </div>

      {showPreview && (
        <div className="p-8 prose prose-blue max-w-none prose-p:text-slate-700 prose-headings:text-blue-900 border-t border-slate-100 bg-slate-50/50">
          <ReactMarkdown
            rehypePlugins={[rehypeRaw]}
            components={components as any}
          >
            {getCleanResultForPreview(result)}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
};

export default ResultDisplay;
