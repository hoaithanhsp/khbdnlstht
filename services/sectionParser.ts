import type { CompetenceSectionPrefix } from '../types.ts';

export interface ParsedCompetenceSection {
  prefix: CompetenceSectionPrefix;
  marker: string; // Ví dụ: "NLS_HOẠT_ĐỘNG_1", "HCM_PHẨM_CHẤT"
  content: string;
  searchPatterns: string[];
  cellLabelPatterns?: string[];
  scopePatterns?: string[];
  anchorId?: string;
  findNextTableCell?: boolean;
}

export const ALL_SECTION_PREFIXES: CompetenceSectionPrefix[] = [
  'NLS',
  'DC',
  'AI',
  'BI',
  'GDHN',
  'NLNN',
  'ATM',
  'HCM',
  'LCPCTN',
  'BDKH',
  'GDQPAN',
  'LTCM',
];

const VIETNAMESE_COMPETENCE_PREFIXES = new Set<CompetenceSectionPrefix>([
  'NLS',
  'AI',
  'GDHN',
  'NLNN',
  'ATM',
  'HCM',
  'LCPCTN',
  'BDKH',
  'GDQPAN',
  'LTCM',
]);

// Các nội dung mặc định thuộc Mục I.3 Về phẩm chất trong KHBD CV 5512
const QUALITY_DEFAULT_PREFIXES = new Set<CompetenceSectionPrefix>(['HCM', 'LCPCTN', 'LTCM']);

export const COLOR_TAG_HEX_MAP: Record<string, string> = {
  red: 'FF0000',
  blue: '0066CC',
  purple: '7C3AED',
  green: '16A34A',
  cyan: '0369A1',
  amber: 'B45309',
  indigo: '4338CA',
  teal: '0F766E',
  olive: '3F6212',
  crimson: 'BE123C',
};

export const PREFIX_DISPLAY_LABELS: Record<CompetenceSectionPrefix, { name: string; icon: string }> = {
  NLS: { name: 'Năng lực số', icon: '📌' },
  DC: { name: 'Digital Competence', icon: '📌' },
  AI: { name: 'Năng lực AI', icon: '🤖' },
  BI: { name: 'Song ngữ Việt - Anh', icon: '🌐' },
  GDHN: { name: 'Giáo dục hòa nhập (KHGDCN)', icon: '♿' },
  NLNN: { name: 'Năng lực Ngoại ngữ', icon: '🌐' },
  ATM: { name: 'An toàn mạng toàn diện (CV 6206)', icon: '🛡️' },
  HCM: { name: 'Tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh (QĐ 2995)', icon: '⭐' },
  LCPCTN: { name: 'Liêm chính, PCTN, tiêu cực & tiết kiệm, chống lãng phí (QĐ 2907)', icon: '⚖️' },
  BDKH: { name: 'Biến đổi khí hậu – Phòng, chống thiên tai', icon: '🌿' },
  GDQPAN: { name: 'Giáo dục quốc phòng và an ninh', icon: '🎖️' },
  LTCM: { name: 'Lý tưởng cách mạng, đạo đức, lối sống', icon: '🚩' },
};

const COMPETENCE_OBJECTIVE_PATTERNS = [
  '2. Về năng lực',
  '2.Về năng lực',
  '2 Về năng lực',
  'Về năng lực',
  'VỀ NĂNG LỰC',
  'Năng lực chung',
  'NĂNG LỰC CHUNG',
  'năng lực chung',
  '2. Năng lực',
  'b) Năng lực',
  'b. Năng lực',
  // Hỗ trợ mẫu KHBD Tiểu học (CV 2345/BGDĐT-GDTH)
  'I. YÊU CẦU CẦN ĐẠT',
  'I. Yêu cầu cần đạt',
  'Yêu cầu cần đạt',
  'I. MỤC TIÊU',
  'MỤC TIÊU',
];

const QUALITY_OBJECTIVE_PATTERNS = [
  '3. Về phẩm chất',
  '3.Về phẩm chất',
  '3 Về phẩm chất',
  'Về phẩm chất',
  'VỀ PHẨM CHẤT',
  '3. Phẩm chất',
  'c) Về phẩm chất',
  'c) Phẩm chất',
  'c. Phẩm chất',
  'Phẩm chất:',
  'Phẩm chất',
  // Fallback cho mẫu Tiểu học CV 2345 hoặc giáo án không tách riêng mục 3
  'I. YÊU CẦU CẦN ĐẠT',
  'I. Yêu cầu cần đạt',
  'Yêu cầu cần đạt',
  '2. Về năng lực',
  'Về năng lực',
  'I. MỤC TIÊU',
  'MỤC TIÊU',
];

/**
 * Parse toàn bộ các khối ===<PREFIX>_<MARKER>=== ... ===END=== từ đầu ra AI
 */
export function parseAllNLSSections(content: string): ParsedCompetenceSection[] {
  const sections: ParsedCompetenceSection[] = [];
  const sectionRegex =
    /===(NLS|DC|AI|BI|GDHN|NLNN|ATM|HCM|LCPCTN|BDKH|GDQPAN|LTCM)_([^=\r\n]+)===([\s\S]*?)===END===/g;

  let match: RegExpExecArray | null;
  while ((match = sectionRegex.exec(content)) !== null) {
    const prefix = match[1] as CompetenceSectionPrefix;
    const marker = match[2].trim();
    const sectionContent = match[3].trim();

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

    if (VIETNAMESE_COMPETENCE_PREFIXES.has(prefix)) {
      if (marker === 'PHẨM_CHẤT' || marker === 'MỤC_TIÊU_PHẨM_CHẤT') {
        searchPatterns = QUALITY_OBJECTIVE_PATTERNS;
      } else if (marker === 'MỤC_TIÊU' || marker === 'MỤC_TIÊU_NĂNG_LỰC' || marker === 'YÊU_CẦU_CẦN_ĐẠT') {
        searchPatterns = QUALITY_DEFAULT_PREFIXES.has(prefix)
          ? QUALITY_OBJECTIVE_PATTERNS
          : COMPETENCE_OBJECTIVE_PATTERNS;
      } else if (
        marker === 'THIẾT_BỊ_HỌC_LIỆU' ||
        marker === 'THIẾT_BỊ' ||
        marker === 'ĐỒ_DÙNG_DẠY_HỌC' ||
        marker === 'PHIẾU_HỌC_TẬP'
      ) {
        searchPatterns = [
          'II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU',
          'THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU',
          'Thiết bị dạy học và học liệu',
          '2. Thiết bị dạy học',
          'II. Thiết bị dạy học và học liệu',
          'THIẾT BỊ DẠY HỌC',
          // Hỗ trợ mẫu Tiểu học CV 2345
          'II. ĐỒ DÙNG DẠY HỌC',
          'II. Đồ dùng dạy học',
          'Đồ dùng dạy học',
          'Học liệu',
        ];
      } else if (
        marker === 'RUBRIC_ĐÁNH_GIÁ' ||
        marker === 'KIỂM_TRA_ĐÁNH_GIÁ' ||
        marker === 'ĐÁNH_GIÁ' ||
        marker === 'RUBRIC' ||
        marker === 'ĐIỀU_CHỈNH_SAU_BÀI_DẠY'
      ) {
        searchPatterns = [
          'IV. KIỂM TRA, ĐÁNH GIÁ',
          'IV. ĐÁNH GIÁ',
          'Kiểm tra, đánh giá',
          'ĐÁNH GIÁ',
          'IV. KIỂM TRA',
          '4. Đánh giá',
          'Đánh giá',
          'Rubric',
          'IV. ĐIỀU CHỈNH SAU BÀI DẠY',
          'IV. Điều chỉnh sau bài dạy',
        ];
      } else if (marker === 'KỊCH_BẢN_TRÒ_CHƠI' || marker === 'TRÒ_CHƠI') {
        searchPatterns = [
          'Hoạt động 1:',
          'Hoạt động 1.',
          'Hoạt động 1',
          'Khởi động',
          'KHỞI ĐỘNG',
          'Mở đầu',
          'MỞ ĐẦU',
        ];
      } else if (
        marker === 'THÁCH_THỨC_AI' ||
        marker === 'BÀI_TẬP_AI_PHẢN_BIỆN' ||
        marker === 'AI_PHẢN_BIỆN' ||
        marker === 'STEM'
      ) {
        searchPatterns = [
          'Vận dụng',
          'VẬN DỤNG',
          'Hoạt động vận dụng',
          'Hoạt động 4',
          'Dự án',
          'DỰ ÁN',
          'Vận dụng mở rộng',
        ];
      } else if (marker.startsWith('HOẠT_ĐỘNG_')) {
        const rest = marker.replace('HOẠT_ĐỘNG_', '');
        const activityMatch = rest.match(/^(\d+(?:[._]\d+)*)(?:_(.+))?$/);
        const actNum = (activityMatch?.[1] ?? rest).replace(/_/g, '.');
        const subPart = activityMatch?.[2] ?? '';
        const parentNum = actNum.split('.')[0];

        const actPatterns = [
          `Hoạt động ${actNum}:`,
          `Hoạt động ${actNum}.`,
          `Hoạt động ${actNum} `,
          `**Hoạt động ${actNum}`,
          `HOẠT ĐỘNG ${actNum}`,
          `HĐ ${actNum}:`,
          `Hoạt động ${actNum}`,
          `HĐ${actNum}`,
          `hoạt động ${actNum}`,
          ...(actNum !== parentNum
            ? [`Hoạt động ${parentNum}:`, `Hoạt động ${parentNum}`, `HOẠT ĐỘNG ${parentNum}`]
            : []),
        ];

        if (subPart === 'NỘI_DUNG') {
          searchPatterns = [
            ...actPatterns,
            'b) Nội dung',
            'b. Nội dung',
            'Nội dung:',
            'b)Nội dung',
            '* Nội dung',
            '- Nội dung',
            'NỘI DUNG',
          ];
        } else if (subPart === 'SẢN_PHẨM') {
          searchPatterns = [
            ...actPatterns,
            'c) Sản phẩm',
            'c. Sản phẩm',
            'Sản phẩm:',
            'c)Sản phẩm',
            '* Sản phẩm',
            '- Sản phẩm',
            'SẢN PHẨM',
          ];
        } else if (subPart === 'TỔ_CHỨC') {
          searchPatterns = actPatterns;
          cellLabelPatterns = ['Chuyển giao', 'Thực hiện', 'Giao nhiệm vụ', 'GV giao nhiệm vụ'];
        } else if (subPart === 'MỤC_TIÊU_HĐ') {
          searchPatterns = [
            ...actPatterns,
            'a) Mục tiêu',
            'a. Mục tiêu',
            'Mục tiêu:',
            'a)Mục tiêu',
            '* Mục tiêu',
            '- Mục tiêu',
          ];
        } else if (subPart === 'BƯỚC_1') {
          scopePatterns = actPatterns;
          searchPatterns = [
            'Bước 1:',
            'Bước 1.',
            'Bước 1 ',
            'bước 1',
            'Giao nhiệm vụ',
            'Chuyển giao nhiệm vụ',
            'Chuyển giao',
          ];
        } else if (subPart === 'BƯỚC_2') {
          scopePatterns = actPatterns;
          searchPatterns = ['Bước 2:', 'Bước 2.', 'Bước 2 ', 'bước 2', 'Thực hiện nhiệm vụ', 'HS thực hiện'];
        } else if (subPart === 'BƯỚC_3') {
          scopePatterns = actPatterns;
          searchPatterns = [
            'Bước 3:',
            'Bước 3.',
            'Bước 3 ',
            'bước 3',
            'Báo cáo',
            'Thảo luận',
            'Trình bày',
            'báo cáo, thảo luận',
          ];
        } else if (subPart === 'BƯỚC_4' || subPart === 'KẾT_LUẬN') {
          scopePatterns = actPatterns;
          searchPatterns = [
            'Bước 4:',
            'Bước 4.',
            'Bước 4 ',
            'bước 4',
            'Kết luận',
            'Nhận định',
            'Đánh giá',
            'kết luận, nhận định',
            'Kết luận, nhận định',
          ];
        } else if (subPart === 'CHUYỂN_GIAO') {
          searchPatterns = actPatterns;
          cellLabelPatterns = ['Chuyển giao', 'Giao nhiệm vụ'];
        } else if (subPart === 'THỰC_HIỆN') {
          searchPatterns = actPatterns;
          cellLabelPatterns = ['Thực hiện'];
        } else {
          searchPatterns = actPatterns;
        }
      } else if (marker === 'NỘI_DUNG') {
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
    } else if (prefix === 'DC') {
      if (marker === 'OBJECTIVES') {
        searchPatterns = [
          'Competences',
          'competences',
          'COMPETENCES',
          '2. Competences',
          'competence',
          '3. Attitudes',
          'Attitudes',
          'attitudes',
          'ATTITUDES',
          'I. OBJECTIVES',
          'OBJECTIVES',
          'I. Objectives',
          '1. Language knowledge',
          'Language knowledge and skills',
        ];
      } else if (marker.startsWith('WARM_UP')) {
        const subPart = marker.replace('WARM_UP_', '');
        const warmUpPatterns = ['A. Warm up', 'A.Warm up', 'Warm up:', 'WARM UP', 'Warm up', 'warm up', 'Warm-up'];
        if (subPart === 'ORGANIZATION' || subPart === '' || marker === 'WARM_UP') {
          searchPatterns = [
            ...warmUpPatterns,
            'd) Organization',
            'd. Organization',
            'Organization:',
            "TEACHER'S ACTIVITIES",
            "STUDENTS' ACTIVITIES",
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
      } else if (marker.startsWith('ACTIVITY_')) {
        const parts = marker.replace('ACTIVITY_', '').split('_');
        const actNum = parts[0];
        const subPart = parts.slice(1).join('_');
        const actPatterns = [
          `Activity ${actNum}:`,
          `Activity ${actNum}.`,
          `Activity ${actNum} `,
          `**Activity ${actNum}`,
          `ACTIVITY ${actNum}`,
          `Activity${actNum}`,
          `Activity ${actNum}`,
          `activity ${actNum}`,
          ...(actNum === '1' ? ['Presentation', 'presentation', 'PRESENTATION'] : []),
          ...(actNum === '2' ? ['Practice', 'practice', 'PRACTICE'] : []),
          ...(actNum === '3' ? ['Production', 'production', 'PRODUCTION'] : []),
        ];

        if (subPart === 'CONTENT') {
          searchPatterns = [...actPatterns, 'b) Content', 'b. Content', 'Content:', 'b)Content', '* Content', '- Content', 'CONTENT'];
        } else if (subPart === 'OUTCOMES') {
          searchPatterns = [...actPatterns, 'c) Outcomes', 'c. Outcomes', 'Outcomes:', 'c)Outcomes', '* Outcomes', '- Outcomes', 'OUTCOMES'];
        } else if (subPart === 'ORGANIZATION') {
          searchPatterns = [
            ...actPatterns,
            'd) Organization',
            'd. Organization',
            'd)Organization',
            'Organization:',
            '* Organization',
            'ORGANIZATION',
            "TEACHER'S ACTIVITIES",
            "STUDENTS' ACTIVITIES",
          ];
        } else if (subPart === 'OBJECTIVE') {
          searchPatterns = [...actPatterns, 'a) Objective', 'a. Objective', 'Objective:', 'a)Objective', '* Objective', '- Objective'];
        } else if (subPart === 'TEACHER_ACTIVITIES') {
          searchPatterns = [...actPatterns, "TEACHER'S ACTIVITIES", "Teacher's Activities", "Teacher's activities"];
        } else if (subPart === 'STUDENT_ACTIVITIES') {
          searchPatterns = [...actPatterns, "STUDENTS' ACTIVITIES", "Students' Activities", "Students' activities"];
        } else {
          searchPatterns = actPatterns;
        }
      } else if (marker.startsWith('CONSOLIDATION')) {
        const subPart = marker.replace('CONSOLIDATION_', '');
        const consolidationPatterns = [
          'C. Consolidation',
          'C.Consolidation',
          'Consolidation:',
          'CONSOLIDATION',
          'Consolidation',
          'consolidation',
        ];
        if (subPart === 'ORGANIZATION' || subPart === '' || marker === 'CONSOLIDATION') {
          searchPatterns = [...consolidationPatterns, 'd) Organization', "TEACHER'S ACTIVITIES"];
        } else {
          searchPatterns = consolidationPatterns;
        }
      } else if (marker.startsWith('HOMEWORK')) {
        searchPatterns = ['D. Homework', 'D.Homework', 'Homework:', 'HOMEWORK', 'Homework', 'homework'];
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
}

const escapeXml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const ALL_COLOR_TAGS_STRIP_REGEX = /<\/?(?:red|blue|purple|green|cyan|amber|indigo|teal|olive|crimson)>/g;

/**
 * Chuyển các dòng nội dung bổ sung sang đoạn WordprocessingML (<w:p>) kèm đúng mã màu của từng năng lực
 */
export function convertMarkdownToWordXml(
  markdown: string,
  mode: 'addition' | 'bilingual' = 'addition',
  includeMathKTD = false
): string {
  const lines = markdown.split('\n');
  let xml = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (
      trimmed.startsWith('[Chèn') ||
      trimmed.startsWith('(Chèn') ||
      trimmed.startsWith('[chèn') ||
      trimmed.startsWith('(chèn') ||
      trimmed.startsWith('(tiếp tục') ||
      trimmed.startsWith('[tiếp tục') ||
      trimmed.startsWith('...') ||
      trimmed.startsWith('===')
    ) {
      continue;
    }

    let processedLine = trimmed.replace(/^\*?\s*Tích hợp NLS:\s*/i, '- ');
    processedLine = processedLine.replace(/<\/?u>/g, '');

    let detectedColorHex: string | undefined;
    let isRedContent = false;
    for (const [tag, hex] of Object.entries(COLOR_TAG_HEX_MAP)) {
      if (trimmed.includes(`<${tag}>`) || trimmed.includes(`</${tag}>`)) {
        detectedColorHex = hex;
        if (tag === 'red') isRedContent = true;
        break;
      }
    }

    processedLine = processedLine.replace(ALL_COLOR_TAGS_STRIP_REGEX, '');
    processedLine = processedLine.replace(/\*\*(.*?)\*\*/g, '$1');
    processedLine = processedLine.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1');

    const content = escapeXml(processedLine);

    if (mode === 'bilingual') {
      xml += `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="475569"/></w:rPr><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
    } else if (detectedColorHex) {
      const fontXml =
        isRedContent && includeMathKTD
          ? '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>'
          : '';
      xml += `<w:p><w:r><w:rPr><w:color w:val="${detectedColorHex}"/>${fontXml}</w:rPr><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
    } else {
      xml += `<w:p><w:r><w:t xml:space="preserve">${content}</w:t></w:r></w:p>`;
    }
  }

  return xml;
}

/**
 * Chuẩn hóa tất cả marker ===<PREFIX>_<MARKER>=== thành tiêu đề trực quan khi xem trước trên Web
 */
export function getCleanResultForPreview(content: string): string {
  return content
    .replace(/===BI_(DOCX_P_\d+)===/g, '\n**🌐 BẢN DỊCH TIẾNG ANH ($1):**\n')
    .replace(
      /===(NLS|DC|AI|GDHN|NLNN|ATM|HCM|LCPCTN|BDKH|GDQPAN|LTCM)_([^=\r\n]+)===/g,
      (_, rawPrefix: string, rawMarker: string) => {
        const prefix = rawPrefix as CompetenceSectionPrefix;
        const meta = PREFIX_DISPLAY_LABELS[prefix] || { name: prefix, icon: '📌' };
        const m = rawMarker.trim();

        if (prefix === 'DC') {
          if (m === 'OBJECTIVES') return '\n**📌 DIGITAL COMPETENCE OBJECTIVES:**\n';
          return `\n**📌 ${m.replace(/_/g, ' ')} (DC):**\n`;
        }

        if (m === 'MỤC_TIÊU' || m === 'MỤC_TIÊU_NĂNG_LỰC' || m === 'YÊU_CẦU_CẦN_ĐẠT') {
          return `\n**${meta.icon} MỤC TIÊU — ${meta.name.toUpperCase()}:**\n`;
        }
        if (m === 'PHẨM_CHẤT' || m === 'MỤC_TIÊU_PHẨM_CHẤT') {
          return `\n**${meta.icon} MỤC TIÊU PHẨM CHẤT — ${meta.name.toUpperCase()}:**\n`;
        }
        if (m.includes('THIẾT_BỊ') || m === 'ĐỒ_DÙNG_DẠY_HỌC') {
          return `\n**${meta.icon} THIẾT BỊ DẠY HỌC & HỌC LIỆU — ${meta.name.toUpperCase()}:**\n`;
        }
        if (m === 'PHIẾU_HỌC_TẬP') {
          return `\n**📄 PHIẾU HỌC TẬP & HỌC LIỆU TƯƠNG TÁC SỐ:**\n`;
        }
        if (m.includes('TRÒ_CHƠI')) {
          return `\n**🎮 KỊCH BẢN TRÒ CHƠI SỐ KHỞI ĐỘNG:**\n`;
        }
        if (m.includes('RUBRIC') || m.includes('ĐÁNH_GIÁ')) {
          return `\n**📊 KIỂM TRA, ĐÁNH GIÁ — ${meta.name.toUpperCase()}:**\n`;
        }
        if (m.includes('THÁCH_THỨC_AI') || m.includes('PHẢN_BIỆN') || m === 'STEM') {
          return `\n**🤖 THÁCH THỨC AI PHẢN BIỆN & STEM:**\n`;
        }

        const actMatch = m.match(/^HOẠT_ĐỘNG_(\d+(?:[._]\d+)*)(?:_(.+))?$/);
        if (actMatch) {
          const actNum = actMatch[1].replace(/_/g, '.');
          const sub = actMatch[2] ? ` - ${actMatch[2].replace(/_/g, ' ')}` : '';
          return `\n**${meta.icon} HOẠT ĐỘNG ${actNum}${sub} (${meta.name}):**\n`;
        }

        return `\n**${meta.icon} ${meta.name.toUpperCase()} — ${m.replace(/_/g, ' ')}:**\n`;
      }
    )
    .replace(/===END===/g, '\n---\n');
}
