import {
  type AdditionalIntegratedContentId,
  type AdditionalIntegrationOptions,
  type CompetenceSectionPrefix,
  type IntegrationLevelCode,
  type LessonInfo,
  Subject,
} from '../types.ts';

export interface IntegratedSubOption {
  id: string;
  codeLabel: string;
  title: string;
  description: string;
}

export interface IntegratedContentDefinition {
  id: AdditionalIntegratedContentId;
  orderInNineDossier: number; // Số thứ tự trong Hồ sơ 9 nội dung (1..9)
  prefix: CompetenceSectionPrefix;
  colorTag: 'cyan' | 'amber' | 'indigo' | 'teal' | 'olive' | 'crimson';
  colorHex: string;
  colorLabelVi: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  fullFrameworkTitle: string;
  defaultTargetIn5512: 'nang_luc' | 'pham_chat';
  ppctColumnAliases: string[];
  subOptionsLabel: string;
  subOptions: IntegratedSubOption[];
}

export interface IntegrationSuitabilityResult {
  level: IntegrationLevelCode;
  badgeText: string;
  legalBasis: string;
  naturalAddresses: string;
  warning?: string;
}

export interface NLSProficiencyInfo {
  capHoc: 'Mầm non' | 'Tiểu học' | 'THCS' | 'THPT';
  code: 'MN' | 'CB1' | 'CB2' | 'TC1' | 'TC2' | 'NC1';
  name: string;
  gradeRangeLabel: string;
  description: string;
}

export function parseSchoolGradeInfo(grade: number | string): {
  isPreschool: boolean;
  numGrade: number;
  capHoc: 'Mầm non' | 'Tiểu học' | 'THCS' | 'THPT';
} {
  if (typeof grade === 'string' && grade.toLowerCase().includes('mầm non')) {
    return { isPreschool: true, numGrade: 0, capHoc: 'Mầm non' };
  }
  const parsed = typeof grade === 'number' ? grade : parseInt(String(grade).replace(/\D/g, ''), 10) || 1;
  if (parsed >= 1 && parsed <= 5) {
    return { isPreschool: false, numGrade: parsed, capHoc: 'Tiểu học' };
  }
  if (parsed >= 6 && parsed <= 9) {
    return { isPreschool: false, numGrade: parsed, capHoc: 'THCS' };
  }
  return { isPreschool: false, numGrade: parsed, capHoc: 'THPT' };
}

/**
 * Xác định Bậc Năng lực số chuẩn theo Phụ lục Công văn 3456/BGDĐT-GDPT (27/6/2025) & TT 02/2025/TT-BGDĐT:
 * - Lớp 1-3: CB1 (Cơ bản 1)
 * - Lớp 4-5: CB2 (Cơ bản 2)
 * - Lớp 6-7: TC1 (Trung cấp 1)
 * - Lớp 8-9: TC2 (Trung cấp 2)
 * - Lớp 10-12: NC1 (Nâng cao 1) — Lưu ý: toàn cấp THPT lớp 10-12 dùng bậc NC1 theo Phụ lục CV 3456.
 */
export function getNLSProficiencyByGrade(grade: number | string): NLSProficiencyInfo {
  const { isPreschool, numGrade } = parseSchoolGradeInfo(grade);
  if (isPreschool) {
    return {
      capHoc: 'Mầm non',
      code: 'MN',
      name: 'Làm quen công nghệ số Mầm non',
      gradeRangeLabel: String(grade),
      description: 'Nhận biết, làm quen thiết bị số trực quan và hình thành thói quen sử dụng an toàn dưới sự hướng dẫn của giáo viên.',
    };
  }
  if (numGrade >= 1 && numGrade <= 3) {
    return {
      capHoc: 'Tiểu học',
      code: 'CB1',
      name: 'Cơ bản 1',
      gradeRangeLabel: 'Lớp 1–3',
      description: 'Thực hiện tác vụ số đơn giản dưới sự hướng dẫn trực tiếp của giáo viên.',
    };
  }
  if (numGrade >= 4 && numGrade <= 5) {
    return {
      capHoc: 'Tiểu học',
      code: 'CB2',
      name: 'Cơ bản 2',
      gradeRangeLabel: 'Lớp 4–5',
      description: 'Tự chủ một phần, thực hiện các thao tác số quen thuộc theo hướng dẫn rõ ràng.',
    };
  }
  if (numGrade >= 6 && numGrade <= 7) {
    return {
      capHoc: 'THCS',
      code: 'TC1',
      name: 'Trung cấp 1',
      gradeRangeLabel: 'Lớp 6–7',
      description: 'Tự chủ giải quyết các vấn đề đơn giản theo quy trình rõ ràng.',
    };
  }
  if (numGrade >= 8 && numGrade <= 9) {
    return {
      capHoc: 'THCS',
      code: 'TC2',
      name: 'Trung cấp 2',
      gradeRangeLabel: 'Lớp 8–9',
      description: 'Độc lập thực hiện, lựa chọn công cụ phù hợp, mô tả và đánh giá quy trình xử lý số.',
    };
  }
  return {
    capHoc: 'THPT',
    code: 'NC1',
    name: 'Nâng cao 1',
    gradeRangeLabel: 'Lớp 10–12',
    description: 'Vận dụng linh hoạt, sáng tạo công nghệ số trong bối cảnh mới, tự đề xuất giải pháp và kiểm chứng kết quả số/AI.',
  };
}

export const INTEGRATED_CONTENT_DEFINITIONS: IntegratedContentDefinition[] = [
  {
    id: 'atm',
    orderInNineDossier: 7,
    prefix: 'ATM',
    colorTag: 'cyan',
    colorHex: '0369A1',
    colorLabelVi: 'màu xanh cổ vịt',
    title: 'Tích hợp giáo dục an toàn mạng toàn diện',
    shortTitle: 'An toàn mạng toàn diện',
    subtitle: 'Khung 8 chủ đề theo CV 6206/BGDĐT-GDPT (năm học 2026–2027) — hiển thị màu xanh cổ vịt',
    fullFrameworkTitle: 'Hướng dẫn giáo dục an toàn mạng toàn diện trong các cơ sở giáo dục phổ thông (Công văn số 6206/BGDĐT-GDPT ngày 14/9/2026, bổ sung CV 8717/BGDĐT-GDĐH ngày 03/12/2026)',
    defaultTargetIn5512: 'nang_luc',
    ppctColumnAliases: ['An toàn mạng', 'Giáo dục an toàn mạng', 'An toàn không gian mạng', 'CV 6206', 'An ninh mạng'],
    subOptionsLabel: 'Chọn chủ đề CV 6206 (để trống để AI tự chọn chủ đề có địa chỉ tự nhiên nhất):',
    subOptions: [
      {
        id: 'atm_1',
        codeLabel: 'Chủ đề 1',
        title: 'Khai thác, đánh giá thông tin số & nhận diện rủi ro',
        description: 'Kiểm chứng nguồn tin, số liệu, biểu đồ gây hiểu nhầm; nhận diện tin giả, lừa đảo trực tuyến.',
      },
      {
        id: 'atm_2',
        codeLabel: 'Chủ đề 2',
        title: 'Giao tiếp, hợp tác, ứng xử văn minh & công dân số',
        description: 'Ứng xử có văn hóa, phòng tránh bắt nạt mạng, hợp tác nhóm trực tuyến an toàn.',
      },
      {
        id: 'atm_3',
        codeLabel: 'Chủ đề 3',
        title: 'Quản lý danh tính số, dữ liệu cá nhân & quyền riêng tư',
        description: 'Bảo mật thông tin cá nhân, dấu chân số, không chia sẻ dữ liệu nhạy cảm lên nền tảng công cộng.',
      },
      {
        id: 'atm_4',
        codeLabel: 'Chủ đề 4',
        title: 'An toàn thiết bị, tài khoản & ứng phó sự cố',
        description: 'Bảo mật mật khẩu/xác thực, nhận biết liên kết độc hại và quy trình xử lý sự cố.',
      },
      {
        id: 'atm_5',
        codeLabel: 'Chủ đề 5',
        title: 'Sức khỏe số & cân bằng đời sống số',
        description: 'Quản lý thời gian màn hình, bảo vệ thị lực, sức khỏe tâm lý và cân bằng học tập – nghỉ ngơi.',
      },
      {
        id: 'atm_6',
        codeLabel: 'Chủ đề 6',
        title: 'Sáng tạo nội dung số & tôn trọng bản quyền',
        description: 'Trích dẫn nguồn hợp lệ, tôn trọng quyền tác giả và sở hữu trí tuệ khi tạo sản phẩm số.',
      },
      {
        id: 'atm_7',
        codeLabel: 'Chủ đề 7',
        title: 'Sử dụng Trí tuệ nhân tạo (AI) an toàn',
        description: 'Không nhập dữ liệu cá nhân vào AI khi chưa được phép; nhận diện ảo giác AI/Deepfake và kiểm chứng đầu ra.',
      },
      {
        id: 'atm_8',
        codeLabel: 'Chủ đề 8',
        title: 'Tìm kiếm hỗ trợ, phục hồi & đóng góp cộng đồng số',
        description: 'Biết kênh báo cáo, tìm sự trợ giúp từ thầy cô/gia đình/cơ quan chức năng và lan tỏa nội dung tích cực.',
      },
    ],
  },
  {
    id: 'hcm',
    orderInNineDossier: 8,
    prefix: 'HCM',
    colorTag: 'amber',
    colorHex: 'B45309',
    colorLabelVi: 'màu vàng cam trầm',
    title: 'Tích hợp học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh',
    shortTitle: 'Tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh',
    subtitle: 'Khung 5 mạch theo QĐ 2995/QĐ-BGDĐT (13/10/2026) — gắn Mục I.3 Phẩm chất & Hoạt động (màu vàng cam trầm)',
    fullFrameworkTitle: 'Khung nội dung giáo dục học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh cho học sinh phổ thông (Quyết định số 2995/QĐ-BGDĐT ngày 13/10/2026)',
    defaultTargetIn5512: 'pham_chat',
    ppctColumnAliases: ['Tư tưởng Hồ Chí Minh', 'Phong cách Hồ Chí Minh', 'Học tập và làm theo Bác', 'QĐ 2995', 'Hồ Chí Minh'],
    subOptionsLabel: 'Chọn mạch nội dung QĐ 2995 (để trống để AI tự chọn mạch phù hợp nhất):',
    subOptions: [
      {
        id: 'hcm_1',
        codeLabel: 'Mạch 1',
        title: 'Yêu nước, lý tưởng độc lập dân tộc & khát vọng cống hiến',
        description: 'Tự hào truyền thống dân tộc, ý thức xây dựng quê hương, định hướng nghề nghiệp phụng sự xã hội.',
      },
      {
        id: 'hcm_2',
        codeLabel: 'Mạch 2',
        title: 'Học tập, lao động, đổi mới sáng tạo & phương pháp làm việc khoa học',
        description: 'Tự học, làm việc có mục tiêu – kế hoạch – phân công rõ ràng, lập luận chặt chẽ và kiểm chứng trước khi kết luận.',
      },
      {
        id: 'hcm_3',
        codeLabel: 'Mạch 3',
        title: 'Đoàn kết, kỷ luật, trách nhiệm & văn hóa ứng xử',
        description: 'Tương trợ bạn học, tôn trọng kỷ luật nhóm, giữ lời hứa và ứng xử nhân ái, khiêm tốn.',
      },
      {
        id: 'hcm_4',
        codeLabel: 'Mạch 4',
        title: 'Giản dị, lành mạnh, tiết kiệm & trách nhiệm cộng đồng/môi trường',
        description: 'Tiết kiệm thời gian, vật tư, nguồn lực trong bài toán tối ưu/thực hành; bảo vệ môi trường sống.',
      },
      {
        id: 'hcm_5',
        codeLabel: 'Mạch 5',
        title: 'Nhân cách trong sáng, trung thực & tự rèn luyện',
        description: 'Trung thực trong học tập, thí nghiệm và kiểm tra; biết tự nhận xét, sửa sai cầu thị.',
      },
    ],
  },
  {
    id: 'lcpctn',
    orderInNineDossier: 9,
    prefix: 'LCPCTN',
    colorTag: 'indigo',
    colorHex: '4338CA',
    colorLabelVi: 'màu chàm',
    title: 'Tích hợp giáo dục liêm chính, PCTN, tiêu cực & tiết kiệm, chống lãng phí',
    shortTitle: 'Liêm chính, PCTN, tiêu cực & tiết kiệm, chống lãng phí',
    subtitle: 'Khung 3 mạch theo QĐ 2907/QĐ-BGDĐT (05/10/2026) — gắn Phẩm chất/Số liệu & Hoạt động (màu chàm)',
    fullFrameworkTitle: 'Khung nội dung giáo dục liêm chính, phòng, chống tham nhũng, tiêu cực và giáo dục tiết kiệm, chống lãng phí cho học sinh phổ thông (Quyết định số 2907/QĐ-BGDĐT ngày 05/10/2026)',
    defaultTargetIn5512: 'pham_chat',
    ppctColumnAliases: ['Liêm chính', 'Phòng chống tham nhũng', 'Tiết kiệm chống lãng phí', 'Liêm chính - tiết kiệm', 'QĐ 2907'],
    subOptionsLabel: 'Chọn mạch nội dung QĐ 2907 (để trống để AI tự chọn mạch phù hợp nhất):',
    subOptions: [
      {
        id: 'lcpctn_1',
        codeLabel: 'Mạch 1',
        title: 'Giáo dục liêm chính (liêm chính học tập, bản quyền, minh bạch dữ liệu/AI)',
        description: 'Thực hành cần, kiệm, liêm, chính; không gian lận, không làm sai lệch số liệu thống kê/thực nghiệm, minh bạch khi dùng AI.',
      },
      {
        id: 'lcpctn_2',
        codeLabel: 'Mạch 2',
        title: 'Phòng, chống tham nhũng, tiêu cực (công khai – minh bạch – giải trình)',
        description: 'Nguyên tắc công bằng, công khai tiêu chí đánh giá, nhận diện xung đột lợi ích trong hoạt động tập thể (hướng phòng ngừa).',
      },
      {
        id: 'lcpctn_3',
        codeLabel: 'Mạch 3',
        title: 'Thực hành tiết kiệm, chống lãng phí (nguồn lực, năng lượng, tài chính cá nhân)',
        description: 'Chi tiêu hợp lý, tối ưu chi phí/vật liệu, hiểu đúng lãi suất thực tế của khoản vay/trả góp, phòng tránh tín dụng đen.',
      },
    ],
  },
  {
    id: 'bdkh',
    orderInNineDossier: 5,
    prefix: 'BDKH',
    colorTag: 'teal',
    colorHex: '0F766E',
    colorLabelVi: 'màu xanh ngọc',
    title: 'Tích hợp biến đổi khí hậu – phòng, chống thiên tai',
    shortTitle: 'Biến đổi khí hậu – phòng, chống thiên tai',
    subtitle: 'Theo QĐ 553/QĐ-TTg, CTrPH 01/2024 & QĐ 2129/QĐ-TTg (2026–2030) — hiển thị màu xanh ngọc',
    fullFrameworkTitle: 'Tích hợp phòng, chống thiên tai và thích ứng biến đổi khí hậu (Quyết định 553/QĐ-TTg đến năm 2030; Chương trình phối hợp 01/CTrPH-BNNPTNT-BGDĐT 2024–2029; Quyết định 2129/QĐ-TTg Kế hoạch PCTT quốc gia 2026–2030)',
    defaultTargetIn5512: 'nang_luc',
    ppctColumnAliases: ['Biến đổi khí hậu', 'BĐKH', 'Phòng chống thiên tai', 'PCTT', 'BĐKH - PCTT', 'Môi trường'],
    subOptionsLabel: 'Chọn hướng khai thác BĐKH – PCTT (để trống để AI tự chọn theo bài học):',
    subOptions: [
      {
        id: 'bdkh_1',
        codeLabel: 'Hướng 1',
        title: 'Phân tích số liệu, biểu đồ & mô hình cảnh báo thiên tai',
        description: 'Khai thác bảng số liệu lượng mưa, nhiệt độ, mực nước lũ, hàm số/thống kê để nhận diện cực đoan và ngưỡng cảnh báo.',
      },
      {
        id: 'bdkh_2',
        codeLabel: 'Hướng 2',
        title: 'Cơ chế khoa học, nguyên nhân & tác động của biến đổi khí hậu',
        description: 'Liên hệ kiến thức tự nhiên, hóa – sinh – vật lí – địa lí với hiệu ứng nhà kính, xâm nhập mặn, suy giảm đa dạng sinh học.',
      },
      {
        id: 'bdkh_3',
        codeLabel: 'Hướng 3',
        title: 'Kỹ năng phòng tránh, ứng phó & giảm nhẹ rủi ro thiên tai tại địa phương',
        description: 'Xây dựng phương án an toàn trước bão, lũ, ngập lụt, sạt lở, dông sét, nắng nóng gắn với thực tiễn cộng đồng.',
      },
      {
        id: 'bdkh_4',
        codeLabel: 'Hướng 4',
        title: 'Lối sống xanh, tiết kiệm năng lượng & phát triển bền vững',
        description: 'Giảm phát thải, tái sử dụng vật liệu, sử dụng năng lượng sạch và tiêu dùng có trách nhiệm với môi trường.',
      },
    ],
  },
  {
    id: 'gdqpan',
    orderInNineDossier: 4,
    prefix: 'GDQPAN',
    colorTag: 'olive',
    colorHex: '3F6212',
    colorLabelVi: 'màu xanh oliu',
    title: 'Tích hợp giáo dục quốc phòng và an ninh',
    shortTitle: 'Giáo dục quốc phòng và an ninh',
    subtitle: 'Lồng ghép Tiểu học & THCS theo Luật GDQPAN Điều 10 & TT 08/2024/TT-BGDĐT (màu xanh oliu)',
    fullFrameworkTitle: 'Lồng ghép nội dung Giáo dục quốc phòng và an ninh trong trường tiểu học, trường THCS (Luật GDQPAN số 30/2013/QH13 Điều 10–11; Thông tư 08/2024/TT-BGDĐT ngày 15/5/2024; cấp THPT thực hiện môn chính khóa theo Thông tư 46/2020/TT-BGDĐT)',
    defaultTargetIn5512: 'nang_luc',
    ppctColumnAliases: ['GDQPAN', 'Quốc phòng an ninh', 'Giáo dục quốc phòng và an ninh', 'QP-AN', 'TT 08/2024'],
    subOptionsLabel: 'Chọn mạch lồng ghép GDQPAN (để trống để AI tự chọn theo địa chỉ bài học):',
    subOptions: [
      {
        id: 'gdqpan_1',
        codeLabel: 'Mạch 1',
        title: 'Truyền thống dựng nước, giữ nước & lòng biết ơn anh hùng liệt sĩ',
        description: 'Liên hệ lịch sử đấu tranh bảo vệ Tổ quốc, truyền thống Quân đội nhân dân và Công an nhân dân Việt Nam.',
      },
      {
        id: 'gdqpan_2',
        codeLabel: 'Mạch 2',
        title: 'Chủ quyền lãnh thổ, biên giới quốc gia & biển đảo Việt Nam',
        description: 'Ý thức bảo vệ chủ quyền biên giới, quần đảo Hoàng Sa, Trường Sa và tài nguyên biển đảo quê hương.',
      },
      {
        id: 'gdqpan_3',
        codeLabel: 'Mạch 3',
        title: 'Kỷ luật, trật tự an toàn xã hội & phòng tránh tai nạn thương tích',
        description: 'Thực hiện nếp sống kỷ luật, an toàn giao thông, phòng cháy chữa cháy, nhận biết vật liệu nổ/nguy hiểm.',
      },
      {
        id: 'gdqpan_4',
        codeLabel: 'Mạch 4',
        title: 'Bảo vệ an ninh thông tin & cảnh giác trên không gian mạng',
        description: 'Không chia sẻ thông tin xuyên tạc, bảo vệ thông tin cá nhân và giữ gìn an ninh học đường.',
      },
    ],
  },
  {
    id: 'ltcm',
    orderInNineDossier: 6,
    prefix: 'LTCM',
    colorTag: 'crimson',
    colorHex: 'BE123C',
    colorLabelVi: 'màu đỏ hồng ngọc',
    title: 'Tích hợp giáo dục lý tưởng cách mạng, đạo đức, lối sống',
    shortTitle: 'Lý tưởng cách mạng, đạo đức, lối sống',
    subtitle: 'Nòng cốt Ngữ văn, GDCD/GDKTPL, HĐTN-HN theo QĐ 2546/QĐ-BGDĐT (THPT) & QĐ 4736/QĐ-BGDĐT (THCS)',
    fullFrameworkTitle: 'Tích hợp nội dung giáo dục lý tưởng cách mạng, đạo đức, lối sống (Quyết định 2546/QĐ-BGDĐT ngày 09/9/2025 cho GDKTPL, Ngữ văn, HĐTN-HN cấp THPT; Quyết định 4736/QĐ-BGDĐT ngày 30/12/2022 cho GDCD, Ngữ văn, HĐTN-HN cấp THCS)',
    defaultTargetIn5512: 'pham_chat',
    ppctColumnAliases: ['Lý tưởng cách mạng', 'Đạo đức lối sống', 'Lý tưởng, đạo đức, lối sống', 'QĐ 2546', 'QĐ 4736'],
    subOptionsLabel: 'Chọn mạch nội dung lý tưởng, đạo đức, lối sống (để trống để AI tự chọn):',
    subOptions: [
      {
        id: 'ltcm_1',
        codeLabel: 'Mạch 1',
        title: 'Lý tưởng cách mạng, lòng yêu nước & khát vọng phát triển đất nước',
        description: 'Bồi dưỡng lý tưởng sống cao đẹp, trách nhiệm thế hệ trẻ đối với sự nghiệp xây dựng và bảo vệ Tổ quốc.',
      },
      {
        id: 'ltcm_2',
        codeLabel: 'Mạch 2',
        title: 'Đạo đức nhân văn, tôn trọng pháp luật & trách nhiệm cộng đồng',
        description: 'Sống nhân ái, nghĩa tình, thượng tôn pháp luật, có trách nhiệm với gia đình, nhà trường và xã hội.',
      },
      {
        id: 'ltcm_3',
        codeLabel: 'Mạch 3',
        title: 'Lối sống văn hóa lành mạnh, bản lĩnh & tự hoàn thiện bản thân',
        description: 'Ứng xử văn minh, chủ động vượt khó, có bản lĩnh trước các biểu hiện lệch chuẩn và lối sống thực dụng.',
      },
    ],
  },
];

const normalizeSubjectName = (subject: Subject | string): string =>
  String(subject || '').trim().toLocaleLowerCase('vi-VN');

function isSubjectInList(subject: Subject | string, patterns: string[]): boolean {
  const s = normalizeSubjectName(subject);
  return patterns.some((p) => s.includes(p.toLocaleLowerCase('vi-VN')));
}

/**
 * Đánh giá mức độ tích hợp chuẩn xác theo Ma trận Mục III của 00-huong-dan-chung.docx (kiểm chứng 11/12/2026)
 */
export function evaluateIntegrationSuitability(
  contentId: AdditionalIntegratedContentId,
  grade: number | string,
  subject: Subject | string
): IntegrationSuitabilityResult {
  const { capHoc } = parseSchoolGradeInfo(grade);

  switch (contentId) {
    case 'gdqpan': {
      if (capHoc === 'THPT') {
        if (isSubjectInList(subject, ['quốc phòng', 'gdqpan'])) {
          return {
            level: 'NC',
            badgeText: 'Mức NC • Môn chính khóa THPT',
            legalBasis: 'Luật GDQPAN 30/2013/QH13 (Điều 11) & Thông tư 46/2020/TT-BGDĐT',
            naturalAddresses: 'Thực hiện đầy đủ yêu cầu cần đạt chương trình môn GDQPAN cấp THPT.',
          };
        }
        return {
          level: 'C',
          badgeText: 'Mức C • Không yêu cầu ở THPT',
          legalBasis: 'Luật GDQPAN 30/2013/QH13 (Điều 11) — THPT đã có môn GDQPAN chính khóa riêng',
          naturalAddresses: 'Chỉ dùng bối cảnh quốc phòng như tình huống thực tiễn tự nguyện (nếu phù hợp), tuyệt đối không viện dẫn TT 08/2024.',
          warning:
            'Theo Luật GDQPAN Điều 11 & TT 46/2020/TT-BGDĐT, ở cấp THPT GDQPAN là môn học chính khóa riêng; TT 08/2024 chỉ áp dụng lồng ghép cho Tiểu học và THCS. Không nên ghi nhãn [Tích hợp GDQPAN] vào KHBD môn khác cấp THPT.',
        };
      }
      if (capHoc === 'Mầm non') {
        return {
          level: 'C',
          badgeText: 'Mức C • Chưa áp dụng ở Mầm non',
          legalBasis: 'Thông tư 08/2024/TT-BGDĐT áp dụng từ cấp Tiểu học và THCS',
          naturalAddresses: 'Giáo dục tình yêu quê hương qua hoạt động làm quen nhẹ nhàng phù hợp độ tuổi.',
          warning: 'Thông tư 08/2024/TT-BGDĐT hướng dẫn lồng ghép GDQPAN từ cấp Tiểu học và THCS.',
        };
      }
      return {
        level: 'B',
        badgeText: `Mức B • Lồng ghép ${capHoc}`,
        legalBasis: 'Luật GDQPAN 30/2013/QH13 (Điều 10) & Thông tư 08/2024/TT-BGDĐT (15/5/2024)',
        naturalAddresses:
          capHoc === 'Tiểu học'
            ? 'Tiếng Việt, Đạo đức, Tự nhiên và Xã hội, Lịch sử và Địa lí, Nghệ thuật, HĐTN (theo địa chỉ bài học).'
            : 'Ngữ văn, GDCD, Lịch sử và Địa lí, Nghệ thuật, HĐTN-HN hoặc bài có địa chỉ thực tiễn trong kế hoạch trường.',
      };
    }

    case 'ltcm': {
      const isCoreThpt = isSubjectInList(subject, [
        'ngữ văn',
        'kinh tế và pháp luật',
        'gdktpl',
        'gdcd',
        'hoạt động trải nghiệm',
        'hđtn',
      ]);
      const isCoreThcs = isSubjectInList(subject, [
        'ngữ văn',
        'gdcd',
        'giáo dục công dân',
        'hoạt động trải nghiệm',
        'hđtn',
      ]);

      if (capHoc === 'THPT') {
        if (isCoreThpt) {
          return {
            level: 'NC',
            badgeText: 'Mức NC • Môn nòng cốt QĐ 2546',
            legalBasis: 'Quyết định 2546/QĐ-BGDĐT (09/9/2025) & Quyết định 1895/QĐ-TTg',
            naturalAddresses: 'Tích hợp trực tiếp trong GDKTPL, Ngữ văn, HĐTN-HN cấp THPT tại bài có chủ đề tương ứng.',
          };
        }
        return {
          level: 'C',
          badgeText: 'Mức C • Ngoài phạm vi QĐ 2546',
          legalBasis: 'QĐ 2546/QĐ-BGDĐT (09/9/2025) chỉ ban hành cho GDKTPL, Ngữ văn, HĐTN-HN cấp THPT',
          naturalAddresses: 'Ghi mục tiêu phẩm chất theo YCCĐ Chương trình GDPT 2018 của môn học, không viện dẫn QĐ 2546.',
          warning:
            'Quyết định 2546/QĐ-BGDĐT chỉ phê duyệt tài liệu tích hợp cho 3 môn/hoạt động cấp THPT: GDKTPL, Ngữ văn, HĐTN-HN. Với môn hiện tại, phẩm chất ghi theo Chương trình GDPT 2018 của môn học, không viện dẫn QĐ 2546.',
        };
      }

      if (capHoc === 'THCS') {
        if (isCoreThcs) {
          return {
            level: 'NC',
            badgeText: 'Mức NC • Môn nòng cốt QĐ 4736',
            legalBasis: 'Quyết định 4736/QĐ-BGDĐT (30/12/2022) — Bộ tài liệu cấp THCS',
            naturalAddresses: 'Tích hợp trực tiếp trong GDCD, Ngữ văn, HĐTN-HN cấp THCS (lưu ý dùng QĐ 4736, không gộp vào QĐ 2546).',
          };
        }
        return {
          level: 'C',
          badgeText: 'Mức C • Ngoài phạm vi QĐ 4736',
          legalBasis: 'QĐ 4736/QĐ-BGDĐT (30/12/2022) chỉ ban hành cho GDCD, Ngữ văn, HĐTN-HN cấp THCS',
          naturalAddresses: 'Ghi mục tiêu phẩm chất theo YCCĐ Chương trình GDPT 2018 của môn học, không viện dẫn QĐ 4736/QĐ 2546.',
          warning:
            'Ở cấp THCS, tài liệu tích hợp đạo đức, lối sống theo QĐ 4736/QĐ-BGDĐT chỉ áp dụng nòng cốt cho GDCD, Ngữ văn, HĐTN-HN. Với môn hiện tại, phẩm chất ghi theo Chương trình GDPT 2018 của môn học.',
        };
      }

      return {
        level: 'C',
        badgeText: 'Mức C • Ghi phẩm chất theo GDPT 2018',
        legalBasis: 'Chương trình GDPT 2018 (QĐ 2546 chỉ áp dụng THPT; QĐ 4736 chỉ áp dụng THCS)',
        naturalAddresses: 'Phát triển 5 phẩm chất chủ yếu qua Đạo đức, Tiếng Việt, HĐTN theo CT GDPT 2018, không viện dẫn QĐ 2546/4736.',
        warning:
          'QĐ 2546/QĐ-BGDĐT (THPT) và QĐ 4736/QĐ-BGDĐT (THCS) không áp dụng cho cấp học này; phẩm chất ghi trực tiếp theo YCCĐ Chương trình GDPT 2018.',
      };
    }

    case 'atm': {
      const isCoreCyber =
        isSubjectInList(subject, ['tin học']) ||
        (capHoc === 'Tiểu học' && isSubjectInList(subject, ['công nghệ']));
      if (isCoreCyber) {
        return {
          level: 'NC',
          badgeText: 'Mức NC • Môn nòng cốt CV 6206',
          legalBasis: 'Công văn 6206/BGDĐT-GDPT (14/9/2026) — Khung 8 chủ đề năm học 2026–2027',
          naturalAddresses: 'Triển khai nòng cốt các chủ đề an toàn mạng gắn với mạch bài học Tin học / Công nghệ.',
        };
      }
      return {
        level: 'B',
        badgeText: 'Mức B • Khi bài có địa chỉ (nếu có)',
        legalBasis: 'Công văn 6206/BGDĐT-GDPT (14/9/2026) — Khuyến khích lồng ghép khi liên quan',
        naturalAddresses:
          'Bài học có khai thác dữ liệu/thống kê mạng, tra cứu nguồn số, sử dụng công cụ AI, tài chính số, bản quyền sản phẩm số.',
      };
    }

    case 'bdkh': {
      return {
        level: 'B',
        badgeText: 'Mức B • Khi bài có số liệu/tình huống',
        legalBasis: 'QĐ 553/QĐ-TTg (đến 2030), CTrPH 01/2024 BNNPTNT–BGDĐT & QĐ 2129/QĐ-TTg (2026–2030)',
        naturalAddresses:
          capHoc === 'Tiểu học'
            ? 'Tự nhiên và Xã hội, Khoa học, Lịch sử và Địa lí, HĐTN, Toán bài số liệu thực tế...'
            : capHoc === 'THCS'
              ? 'Khoa học tự nhiên, Lịch sử và Địa lí, Công nghệ, GDCD, HĐTN, Toán thống kê/biểu đồ...'
              : 'Địa lí, Sinh học, Vật lí, Hóa học, Công nghệ, GDKTPL, HĐTN-HN, Toán thống kê/hàm số mô hình thực tế...',
      };
    }

    case 'hcm': {
      return {
        level: 'B',
        badgeText: 'Mức B • Theo địa chỉ tự nhiên',
        legalBasis: 'Quyết định 2995/QĐ-BGDĐT (13/10/2026) — Khung 5 mạch toàn phổ thông',
        naturalAddresses:
          'Ngữ văn/Tiếng Việt, Lịch sử, Đạo đức/GDCD/GDKTPL, HĐTN-HN; với Toán/KHTN/Tin học ưu tiên Mạch 2 (phương pháp làm việc khoa học), Mạch 4 (tiết kiệm nguồn lực tối ưu), Mạch 5 (trung thực học tập).',
      };
    }

    case 'lcpctn': {
      return {
        level: 'B',
        badgeText: 'Mức B • Tại địa chỉ phù hợp',
        legalBasis: 'Quyết định 2907/QĐ-BGDĐT (05/10/2026) — Khung 3 mạch toàn phổ thông',
        naturalAddresses:
          'Đạo đức/GDCD/GDKTPL, Toán bài tiền tệ/lãi suất/tài chính cá nhân/tối ưu/thống kê minh bạch, Tin học (liêm chính dữ liệu & AI), HĐTN-HN.',
      };
    }
  }
}

export function getSelectedAdditionalIntegrationIds(
  options: AdditionalIntegrationOptions
): AdditionalIntegratedContentId[] {
  const selected: AdditionalIntegratedContentId[] = [];
  if (options.includeCyberSafety) selected.push('atm');
  if (options.includeHoChiMinh) selected.push('hcm');
  if (options.includeIntegrity) selected.push('lcpctn');
  if (options.includeClimateChange) selected.push('bdkh');
  if (options.includeNationalDefense) selected.push('gdqpan');
  if (options.includeRevolutionaryIdeals) selected.push('ltcm');
  return selected;
}

function getSelectedSubOptionIds(
  id: AdditionalIntegratedContentId,
  options: AdditionalIntegrationOptions
): string[] {
  switch (id) {
    case 'atm':
      return options.cyberSafetyTopics || [];
    case 'hcm':
      return options.hoChiMinhStrands || [];
    case 'lcpctn':
      return options.integrityStrands || [];
    case 'bdkh':
      return options.climateChangeThemes || [];
    case 'gdqpan':
      return options.nationalDefenseThemes || [];
    case 'ltcm':
      return options.revolutionaryIdealsThemes || [];
  }
}

/**
 * Tạo hướng dẫn trích xuất cột PPCT cho các nội dung tích hợp mới được bật (khi giáo viên tải kèm file PPCT)
 */
export function formatAdditionalPPCTRules(options: AdditionalIntegrationOptions): string {
  const selectedIds = getSelectedAdditionalIntegrationIds(options);
  if (selectedIds.length === 0) return '';

  const blocks = selectedIds.map((id, idx) => {
    const def = INTEGRATED_CONTENT_DEFINITIONS.find((d) => d.id === id)!;
    const targetMarker =
      def.defaultTargetIn5512 === 'pham_chat'
        ? `===${def.prefix}_PHẨM_CHẤT===`
        : `===${def.prefix}_MỤC_TIÊU===`;
    return `
      📌 BỔ SUNG ${idx + 1}. TRÍCH XUẤT CỘT ${def.shortTitle.toUpperCase()} (${def.prefix}):
         - Tìm cột trong PPCT có tên thuộc nhóm: ${def.ppctColumnAliases.map((a) => `"${a}"`).join(', ')} (hoặc cột "Nội dung tích hợp" có ghi rõ ${def.shortTitle}).
         - NẾU TRONG PPCT CÓ CỘT/NỘI DUNG NÀY CHO ĐÚNG BÀI HỌC: Trích xuất NGUYÊN VĂN 100% nội dung trong ô đó, đưa vào khối ${targetMarker} với thẻ màu <${def.colorTag}>...</${def.colorTag}>.
         - NẾU TRONG PPCT KHÔNG CÓ CỘT NÀY HOẶC Ô ĐỂ TRỐNG: Áp dụng Khung tham chiếu pháp lý chuẩn của ${def.shortTitle} bên dưới, chọn đúng 1 địa chỉ tự nhiên nhất với bài học.`;
  });

  return blocks.join('\n');
}

/**
 * Sinh khối prompt chi tiết, chuẩn pháp lý (kiểm chứng 11/12/2026) cho các nội dung tích hợp được chọn trong bộ 9 nội dung
 */
export function formatAdditionalIntegrationsForPrompt(
  info: LessonInfo,
  options: AdditionalIntegrationOptions
): string {
  const selectedIds = getSelectedAdditionalIntegrationIds(options);
  if (selectedIds.length === 0) return '';

  const hasDist = Boolean(info.distributionContent && info.distributionContent.trim().length > 0);
  const { capHoc } = parseSchoolGradeInfo(info.grade);
  const isPrimarySchool = capHoc === 'Tiểu học';

  const sections: string[] = [
    `
    =========================================================
    🏛️ HỆ THỐNG CÁC NỘI DUNG GIÁO DỤC TÍCH HỢP BỔ SUNG THEO QUY ĐỊNH BỘ GD&ĐT:
    4 NGUYÊN TẮC PHÁP LÝ & SƯ PHẠM XUYÊN SUỐT (BẮT BUỘC TUÂN THỦ):
    1. Tích hợp theo "địa chỉ tự nhiên" của bài học, tuyệt đối tránh gượng ép, quá tải hoặc gắn nhãn hình thức.
    2. Mục tiêu nào ghi ở Mục I (Năng lực hoặc Phẩm chất) BẮT BUỘC phải có hoạt động học tập thật của HS, sản phẩm cụ thể và cách GV kiểm chứng tương ứng ở Mục III (Tiến trình dạy học). Không ghi mục tiêu rồi bỏ trống tiến trình!
    3. KHÔNG làm phát sinh yêu cầu cần đạt kiến thức bắt buộc mới, KHÔNG phát sinh tiết học riêng, bài kiểm tra hay đầu điểm đánh giá riêng.
    4. Trích dẫn ĐÚNG cấp học, ĐÚNG số hiệu và ĐẦY ĐỦ tên văn bản hiện hành; viết mục tiêu bằng động từ hành vi quan sát được (tránh viết chung chung "có ý thức...", "nâng cao nhận thức..." mà không kèm hành vi cụ thể của HS).
    ${options.integrationAddressNote?.trim() ? `\n    📌 ĐỊA CHỈ / GỢI Ý TÍCH HỢP DO GIÁO VIÊN / TỔ CHUYÊN MÔN CHỈ ĐỊNH: "${options.integrationAddressNote.trim()}" (Ưu tiên bám sát địa chỉ này).` : ''}`,
  ];

  for (const id of selectedIds) {
    const def = INTEGRATED_CONTENT_DEFINITIONS.find((d) => d.id === id)!;
    const suitability = evaluateIntegrationSuitability(id, info.grade, info.subject);
    const chosenSubIds = getSelectedSubOptionIds(id, options);
    const chosenSubs =
      chosenSubIds.length > 0
        ? def.subOptions.filter((s) => chosenSubIds.includes(s.id))
        : def.subOptions;

    const objectiveMarker = isPrimarySchool
      ? `===${def.prefix}_MỤC_TIÊU===`
      : def.defaultTargetIn5512 === 'pham_chat'
        ? `===${def.prefix}_PHẨM_CHẤT===`
        : `===${def.prefix}_MỤC_TIÊU===`;

    const targetSectionDesc = isPrimarySchool
      ? 'Mục I. Yêu cầu cần đạt (theo CV 2345/BGDĐT-GDTH)'
      : def.defaultTargetIn5512 === 'pham_chat'
        ? 'Mục I.3. Về phẩm chất (theo Phụ lục IV, CV 5512/BGDĐT-GDTrH)'
        : 'Mục I.2. Về năng lực (theo Phụ lục IV, CV 5512/BGDĐT-GDTrH)';

    let specificRules = '';
    if (id === 'atm') {
      specificRules = `
      - LƯU Ý PHÁP LÝ BẮT BUỘC VỀ MÃ CHỦ ĐỀ CV 6206/BGDĐT-GDPT:
        + Phụ lục chính thức kèm CV 6206/BGDĐT-GDPT chỉ đánh số Chủ đề 1 đến Chủ đề 8, KHÔNG có mã chính thức "ATM1"–"ATM8" của Bộ.
        + Khi trích dẫn trong giáo án, BẮT BUỘC ghi dạng: "(Chủ đề X, CV 6206/BGDĐT-GDPT)" hoặc "(Chủ đề X — ATM_X theo quy ước tập huấn, CV 6206/BGDĐT-GDPT)". Không trình bày ATM1 như mã chỉ báo pháp quy của Bộ.
        + Nếu hoạt động an toàn mạng trùng địa chỉ với Năng lực số (ví dụ đánh giá độ tin cậy nguồn dữ liệu số 1.2 trùng Chủ đề 1 CV 6206), hãy thiết kế nội dung bổ trợ gọn gàng về nhận diện rủi ro/bảo vệ dữ liệu cá nhân để KHÔNG lặp lại nguyên câu với khối NLS.`;
    } else if (id === 'hcm') {
      specificRules = `
      - LƯU Ý PHÁP LÝ BẮT BUỘC VỀ TÊN KHUNG QĐ 2995/QĐ-BGDĐT:
        + Phải hiểu và viện dẫn đúng tên đầy đủ: "${def.fullFrameworkTitle}" (có đầy đủ cụm "học tập, thực hành" và "phương pháp").
        + Ghi tại ${targetSectionDesc} bằng hành vi cụ thể HS thực hiện trong tiết học + chú thích mạch và QĐ 2995/QĐ-BGDĐT trong ngoặc, ví dụ: "(Mạch 2: phương pháp làm việc khoa học — QĐ 2995/QĐ-BGDĐT)".
        + TUYỆT ĐỐI không chèn khẩu hiệu chính trị hình thức vào bài toán/kỹ thuật thuần túy; với Toán/KHTN hãy gắn tự nhiên qua lập kế hoạch giải quyết vấn đề khoa học, kiểm chứng kết quả trước khi kết luận (Mạch 2), tối ưu tiết kiệm nguồn lực (Mạch 4) hoặc trung thực số liệu (Mạch 5).`;
    } else if (id === 'lcpctn') {
      specificRules = `
      - LƯU Ý PHÁP LÝ BẮT BUỘC VỀ TÊN KHUNG QĐ 2907/QĐ-BGDĐT:
        + Phải hiểu và viện dẫn đúng tên đầy đủ: "${def.fullFrameworkTitle}" (có đầy đủ "tiêu cực" và "chống lãng phí").
        + Ghi tại ${targetSectionDesc} (hoặc Mục I.2 nếu gắn trực tiếp năng lực phân tích minh bạch số liệu) bằng hành vi đo được + chú thích mạch và QĐ 2907/QĐ-BGDĐT trong ngoặc, ví dụ: "(Mạch 3: tiết kiệm, chống lãng phí — QĐ 2907/QĐ-BGDĐT)".
        + Định hướng giáo dục nhân cách và phòng ngừa phù hợp lứa tuổi (minh bạch số liệu, liêm chính học tập/dùng AI, tối ưu chi phí, tài chính cá nhân minh bạch, không vay nóng/tín dụng đen); TUYỆT ĐỐI không biến giờ học thành tiết dạy nghiệp vụ điều tra, xử lý tham nhũng.`;
    } else if (id === 'bdkh') {
      specificRules = `
      - LƯU Ý PHÁP LÝ BẮT BUỘC VỀ CĂN CỨ BĐKH – PCTT:
        + Chỉ viện dẫn các văn bản CÒN HIỆU LỰC: Quyết định 553/QĐ-TTg (đến 2030), Chương trình phối hợp 01/CTrPH-BNNPTNT-BGDĐT (2024–2029) và Quyết định 2129/QĐ-TTg (Kế hoạch PCTT quốc gia 2026–2030).
        + TUYỆT ĐỐI KHÔNG viện dẫn Quyết định 3162/QĐ-BGDĐT (đã hết giai đoạn 2021–2025).
        + Nếu đưa số liệu thiên tai/khí hậu vào bài toán/tình huống: phải dùng số liệu có nguồn thực tế hoặc ghi chú rõ "(số liệu giả định phục vụ mục đích học tập)" tại Mục II / đề bài.`;
    } else if (id === 'gdqpan') {
      specificRules =
        suitability.level === 'C' && capHoc === 'THPT'
          ? `
      - ⚠️ CẢNH BÁO PHÁP LÝ QUAN TRỌNG (MỨC C Ở CẤP THPT):
        + Theo Luật GDQPAN Điều 11 và TT 46/2020/TT-BGDĐT, ở cấp THPT GDQPAN là môn học chính khóa riêng; TT 08/2024/TT-BGDĐT CHỈ áp dụng lồng ghép cho Tiểu học và THCS.
        + Vì giáo viên vẫn bật tùy chọn này cho môn ${info.subject} lớp ${info.grade}, CHỈ được thiết kế một tình huống/bài toán thực tiễn tự nhiên mang bối cảnh quê hương, biển đảo, kỷ luật hoặc an toàn thông tin; TUYỆT ĐỐI KHÔNG ghi nhãn "[Tích hợp GDQPAN bắt buộc]" và TUYỆT ĐỐI KHÔNG viện dẫn Thông tư 08/2024/TT-BGDĐT cho lớp 10–12!`
          : `
      - LƯU Ý PHÁP LÝ BẮT BUỘC VỀ GDQPAN:
        + Căn cứ: ${suitability.legalBasis}.
        + Lồng ghép nhẹ nhàng, tự nhiên qua hình ảnh, tư liệu, tình huống thực tiễn phù hợp tâm lý lứa tuổi ${capHoc}; không áp đặt kiến thức quân sự vượt cấp.`;
    } else if (id === 'ltcm') {
      specificRules =
        suitability.level === 'C'
          ? `
      - ⚠️ CẢNH BÁO PHÁP LÝ QUAN TRỌNG (MỨC C VỚI MÔN ${String(info.subject).toUpperCase()} CẤP ${capHoc.toUpperCase()}):
        + QĐ 2546/QĐ-BGDĐT chỉ áp dụng cho GDKTPL, Ngữ văn, HĐTN-HN cấp THPT; QĐ 4736/QĐ-BGDĐT chỉ áp dụng cho GDCD, Ngữ văn, HĐTN-HN cấp THCS.
        + Vì giáo viên vẫn bật tùy chọn này cho môn ${info.subject} lớp ${info.grade}, hãy bồi dưỡng phẩm chất yêu nước, nhân ái, chăm chỉ, trung thực, trách nhiệm gắn với hoạt động bài học theo đúng Yêu cầu cần đạt của Chương trình GDPT 2018 môn ${info.subject}; TUYỆT ĐỐI KHÔNG viện dẫn sai số hiệu QĐ 2546 hay QĐ 4736 cho môn/cấp này!`
          : `
      - LƯU Ý PHÁP LÝ BẮT BUỘC:
        + Viện dẫn ĐÚNG văn bản theo cấp học hiện tại (${capHoc}): ${suitability.legalBasis} (TUYỆT ĐỐI không lấy QĐ 2546 của THPT gán cho THCS hoặc ngược lại).`;
    }

    sections.push(`
    ---------------------------------------------------------
    🔹 NỘI DUNG TÍCH HỢP SỐ ${def.orderInNineDossier}: ${def.shortTitle.toUpperCase()} (Prefix XML: ${def.prefix}_ | Thẻ màu: <${def.colorTag}>...</${def.colorTag}> — ${def.colorLabelVi})
    - Tên khung & căn cứ pháp lý: ${def.fullFrameworkTitle}
    - Mức độ tích hợp với Lớp ${info.grade} – Môn ${info.subject}: ${suitability.badgeText} (${suitability.legalBasis})
    ${hasDist ? `- KHI CÓ PPCT: Ưu tiên kiểm tra cột ${def.ppctColumnAliases.slice(0, 3).join(' / ')} trong PPCT để trích xuất nguyên văn nếu có; nếu không có cột này thì chọn 1 mạch phù hợp nhất dưới đây.` : ''}
    - ${chosenSubIds.length > 0 ? 'CÁC MẠCH/CHỦ ĐỀ GIÁO VIÊN ĐÃ CHỌN CỤ THỂ (BẮT BUỘC BÁM SÁT)' : 'DANH MỤC MẠCH/CHỦ ĐỀ THAM CHIẾU (CHỌN 1 MẠCH CÓ ĐỊA CHỈ TỰ NHIÊN NHẤT VỚI BÀI DẠY)'}:
${chosenSubs.map((s) => `      + [${s.codeLabel}] ${s.title}: ${s.description}`).join('\n')}
    ${specificRules}
    - CẤU TRÚC MARKER XML BẮT BUỘC CHO ${def.prefix}:
      1) Tại ${targetSectionDesc}:
         ${objectiveMarker}
         <${def.colorTag}>- ${def.shortTitle} (${suitability.level === 'C' ? 'Phẩm chất/tình huống thực tiễn GDPT 2018' : suitability.legalBasis.split('—')[0].trim()}): HS [động từ quan sát được] [việc HS làm cụ thể trong bài] [qua sản phẩm/hoạt động nào].</${def.colorTag}>
         ===END===
      2) Tại Mục II. Thiết bị dạy học và học liệu (CHỈ sinh khối ===${def.prefix}_THIẾT_BỊ_HỌC_LIỆU=== nếu hoạt động thật sự cần thêm tư liệu/bảng số liệu/phiếu tình huống kèm phương án dự phòng).
      3) Tại Mục III. Tiến trình dạy học (BẮT BUỘC có ít nhất 1 khối hoạt động tương ứng với mục tiêu đã ghi):
         + Nếu mục d) của Hoạt động X chia Bước 1..4: dùng ===${def.prefix}_HOẠT_ĐỘNG_X_BƯỚC_1=== .. ===${def.prefix}_HOẠT_ĐỘNG_X_BƯỚC_4===
         + Nếu mục d) của Hoạt động X là bảng 2 cột (Chuyển giao / Thực hiện) hoặc bật chế độ Toán KTD: dùng ===${def.prefix}_HOẠT_ĐỘNG_X_CHUYỂN_GIAO=== và/hoặc ===${def.prefix}_HOẠT_ĐỘNG_X_THỰC_HIỆN===
         + Nếu mục d) không chia bước/bảng: dùng ===${def.prefix}_HOẠT_ĐỘNG_X_TỔ_CHỨC=== (hoặc _SẢN_PHẨM / _NỘI_DUNG).
         + Mọi dòng nội dung của ${def.shortTitle} BẮT BUỘC bọc trong thẻ <${def.colorTag}>...</${def.colorTag}>.`);
  }

  sections.push('    =========================================================');
  return sections.join('\n');
}
