import { ThinkingLevel, type GenerateContentConfig } from "@google/genai";
import { BilingualMode, LessonInfo, ProcessingOptions, Subject, type DocxTextAnchor } from "../types";
import {
  apiKeyManager,
  checkServerProxyAvailable,
  consumeGeminiStream,
  getServerProxyStatus,
  isGemini3Or4,
  isLiteModel,
  runWithGeminiResilience,
  type AiProvider,
} from "./googleAiApi";
import {
  formatBilingualAnchorCatalog,
  generateCompleteBilingualBlocks,
  getTranslatableBilingualAnchors,
  removeBilingualBlocks,
} from './bilingualBatching';

const compactWhitespaceForPrompt = (raw?: string): string => {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const STREAM_PREFIX_GROUP_NAMES: Record<string, string> = {
  NLS: 'Năng lực số',
  DC: 'Digital Competence',
  AI: 'Năng lực AI',
  GDHN: 'Giáo dục hòa nhập (KHGDCN)',
  NLNN: 'Năng lực Ngoại ngữ',
  BI: 'Song ngữ Việt - Anh',
  ATM: 'An toàn mạng (CV 6206)',
  HCM: 'Tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh',
  LCPCTN: 'Liêm chính, PCTN & tiết kiệm',
  BDKH: 'Biến đổi khí hậu – PCTT',
  GDQPAN: 'Giáo dục quốc phòng và an ninh',
  LTCM: 'Lý tưởng cách mạng, đạo đức, lối sống',
};

const formatStreamingSectionLabel = (prefix: string, rawMarker: string): string => {
  const marker = rawMarker.trim();
  const groupName = STREAM_PREFIX_GROUP_NAMES[prefix] || 'Năng lực số';

  if (prefix === 'BI') return `${groupName} (${marker})`;
  if (marker === 'MỤC_TIÊU' || marker === 'OBJECTIVES' || marker === 'YÊU_CẦU_CẦN_ĐẠT') return `Mục tiêu ${groupName}`;
  if (marker === 'PHẨM_CHẤT' || marker === 'MỤC_TIÊU_PHẨM_CHẤT') return `Mục tiêu phẩm chất (${groupName})`;
  if (marker.includes('THIẾT_BỊ') || marker === 'ĐỒ_DÙNG_DẠY_HỌC') return `Thiết bị & Học liệu (${groupName})`;
  if (marker.includes('PHIẾU_HỌC_TẬP')) return `Phiếu học tập số`;
  if (marker.includes('TRÒ_CHƠI')) return `Kịch bản trò chơi khởi động`;
  if (marker.includes('RUBRIC') || marker.includes('ĐÁNH_GIÁ')) return `Kiểm tra, đánh giá (${groupName})`;
  if (marker.includes('THÁCH_THỨC_AI') || marker.includes('STEM')) return `Thách thức AI / STEM`;

  const actMatch = marker.match(/^(?:HOẠT_ĐỘNG|ACTIVITY)_(\d+(?:[._]\d+)*)(?:_(.+))?$/);
  if (actMatch) {
    const actNum = actMatch[1].replace(/_/g, '.');
    const sub = actMatch[2] || '';
    const subLabel =
      sub === 'CHUYỂN_GIAO'
        ? 'Chuyển giao nhiệm vụ'
        : sub === 'THỰC_HIỆN'
          ? 'Thực hiện nhiệm vụ'
          : sub === 'TỔ_CHỨC' || sub === 'ORGANIZATION'
            ? 'Tổ chức thực hiện'
            : sub === 'NỘI_DUNG' || sub === 'CONTENT'
              ? 'Nội dung'
              : sub === 'SẢN_PHẨM' || sub === 'OUTCOMES'
                ? 'Sản phẩm'
                : sub.startsWith('BƯỚC_')
                  ? `Bước ${sub.replace('BƯỚC_', '')}`
                  : '';
    return subLabel ? `Hoạt động ${actNum} — ${subLabel} (${groupName})` : `Hoạt động ${actNum} (${groupName})`;
  }

  return `${groupName}: ${marker.replace(/_/g, ' ')}`;
};

const extractStreamProgressSnapshot = (fullText: string) => {
  const completedMatches = fullText.match(/===END===/g);
  const completedSections = completedMatches ? completedMatches.length : 0;

  const markerRegex = /===(NLS|DC|AI|GDHN|NLNN|BI|ATM|HCM|LCPCTN|BDKH|GDQPAN|LTCM)_([^=\r\n]+)===/g;
  let lastMatch: RegExpExecArray | null = null;
  let current: RegExpExecArray | null;
  while ((current = markerRegex.exec(fullText)) !== null) {
    lastMatch = current;
  }

  const currentSectionLabel = lastMatch
    ? formatStreamingSectionLabel(lastMatch[1], lastMatch[2])
    : undefined;

  return {
    charsReceived: fullText.length,
    completedSections,
    currentSectionLabel,
  };
};

const createGeminiConfig = ({
  model,
  provider = 'gemini',
  systemInstruction,
  maxOutputTokens,
  responseMimeType,
  thinkingLevel,
  omitThinkingConfig = false,
  abortSignal,
}: {
  model: string;
  provider?: AiProvider;
  systemInstruction: string;
  maxOutputTokens: number;
  responseMimeType?: string;
  thinkingLevel?: ThinkingLevel;
  omitThinkingConfig?: boolean;
  abortSignal?: AbortSignal;
}): GenerateContentConfig => {
  const config: GenerateContentConfig = {
    systemInstruction,
    maxOutputTokens,
    ...(responseMimeType ? { responseMimeType } : {}),
    ...(abortSignal ? { abortSignal } : {}),
  };

  if (isGemini3Or4(model)) {
    // Gemini 4.x & 3.x: TUYỆT ĐỐI không gửi temperature/topP/topK/thinkingBudget
    if (provider === 'gemini' && !isLiteModel(model) && !omitThinkingConfig) {
      const requested = thinkingLevel || ThinkingLevel.MEDIUM;
      const safeLevel = requested === ThinkingLevel.MINIMAL ? ThinkingLevel.LOW : requested;
      config.thinkingConfig = { thinkingLevel: safeLevel };
    }
  } else {
    config.temperature = 0.1;
  }

  return config;
};

const getBilingualContext = (
  mode: BilingualMode = 'none',
  requestedSection = '',
  anchors: DocxTextAnchor[] = []
): string => {
  if (mode === 'none') return '';

  const anchorCatalog = formatBilingualAnchorCatalog(anchors);

  const sharedRules = `
    QUY TẮC DỊCH VIỆT - ANH THEO XML INJECTION (BẮT BUỘC):
    - Dịch tự nhiên, đúng nghĩa sư phạm và đúng thuật ngữ chuyên môn; không dịch máy móc từng từ.
    - Dùng thuật ngữ Lesson Plan chuẩn: Mục tiêu = Objectives; Nội dung = Content; Sản phẩm = Products; Tổ chức thực hiện = Implementation/Procedures; Hoạt động của giáo viên = Teacher's Activities; Hoạt động của học sinh = Students' Activities; Khởi động = Warm-up; Hình thành kiến thức mới = New Knowledge Formation; Luyện tập = Practice; Vận dụng = Application.
    - TUYỆT ĐỐI không chép lại, sửa, rút gọn hay sắp xếp lại nội dung tiếng Việt gốc.
    - Không dịch công thức Toán/Hóa, kí hiệu khoa học, đơn vị đo, mã năng lực, mã PPCT. Với neo có cờ CÓ_CÔNG_THỨC_HOẶC_OLE, chỉ dịch phần chữ tự nhiên và không mô phỏng lại công thức.
    - Mỗi bản dịch phải là một khối độc lập theo đúng mẫu:
      ===BI_DOCX_P_0001===
      English translation only
      ===END===
    - Mã sau BI_ phải giữ NGUYÊN mã neo đã cung cấp. Không tự tạo mã, không đổi mã, không gộp nhiều mã vào một khối.
    - Chỉ ghi bản tiếng Anh trong khối BI; không lặp lại tiếng Việt. Hệ thống sẽ tự chèn bản dịch ngay sau đoạn/ô bảng gốc bằng XML.
    - Không thêm kiến thức mới chỉ để phục vụ bản dịch; hai ngôn ngữ phải tương đương về ý nghĩa, nhiệm vụ, sản phẩm và tiêu chí đánh giá.

    DANH SÁCH NEO XML CỦA GIÁO ÁN GỐC:
    ${anchorCatalog}`;

  if (mode === 'full') {
    return `
    =========================================================
    🌐 YÊU CẦU TẠO SONG NGỮ VIỆT - ANH TOÀN BỘ GIÁO ÁN:
    - Tạo khối BI cho TẤT CẢ neo có nội dung ngôn ngữ tự nhiên, gồm tiêu đề, mục tiêu, thiết bị, từng hoạt động, lời dẫn, câu hỏi, nhiệm vụ, sản phẩm, tiêu chí, bài tập và đáp án.
    - Có thể bỏ qua neo chỉ gồm số thứ tự, ký hiệu hoặc công thức không có câu chữ cần dịch.
    ${sharedRules}
    =========================================================`;
  }

  const sectionRule = requestedSection.trim()
    ? `- Chỉ tạo song ngữ cho phần giáo viên chỉ định: "${requestedSection.trim()}".`
    : `- Tự phân tích giáo án và chọn MỘT phần phù hợp nhất để tạo song ngữ; ưu tiên Hoạt động khởi động, trò chơi, hoạt động giao tiếp hoặc phần có từ khóa tiếng Anh.`;

  return `
    =========================================================
    🌐 YÊU CẦU TẠO SONG NGỮ VIỆT - ANH MỘT PHẦN GIÁO ÁN:
    ${sectionRule}
    - Chỉ trả các khối BI ứng với những neo thuộc phần được chọn; không tạo khối BI cho phần khác.
    ${sharedRules}
    =========================================================`;
};

const FULL_BILINGUAL_SYSTEM_INSTRUCTION = `
Bạn là chuyên gia dịch giáo án Việt - Anh. Nhiệm vụ duy nhất là dịch ĐỦ mọi neo XML được cung cấp.
- Chỉ trả về các khối ===BI_DOCX_P_XXXX=== ... ===END=== theo đúng thứ tự đầu vào.
- Mỗi neo phải có đúng một khối. Không bỏ qua tiêu đề, câu hỏi, nhiệm vụ, nội dung trong bảng hay phần Tiến trình dạy học.
- Chỉ ghi tiếng Anh trong khối; không lặp tiếng Việt, không giải thích, không dùng code fence.
- Dịch tự nhiên, đúng thuật ngữ sư phạm: Objectives, Content, Products, Implementation/Procedures, Teacher's Activities, Students' Activities, Warm-up, New Knowledge Formation, Practice, Application.
- Giữ nguyên công thức, kí hiệu khoa học, đơn vị đo, mã năng lực và mã PPCT. Với neo có MathType/OLE, chỉ dịch phần chữ tự nhiên, không mô phỏng lại công thức.
- Không thêm, xóa, gộp hoặc đổi mã neo.`;

const createFullBilingualBatchPrompt = (
  info: LessonInfo,
  anchors: DocxTextAnchor[]
): string => `
Dịch đầy đủ ${anchors.length} neo sau từ tiếng Việt sang tiếng Anh.
Môn: ${info.subject}. Lớp: ${info.grade}.

MẪU BẮT BUỘC CHO TỪNG NEO:
===BI_DOCX_P_0001===
English translation only
===END===

DANH SÁCH NEO CẦN DỊCH TRONG LƯỢT NÀY:
${formatBilingualAnchorCatalog(anchors)}

Tự kiểm tra số khối đầu ra phải đúng bằng ${anchors.length}.`;

// Hàm xác định mức độ NLS phù hợp theo cấp lớp (Theo Hướng dẫn QĐ 2422 / TT 02/2025/TT-BGDĐT)
function getGradeLevelGuidance(grade: number | string): string {
  if (typeof grade === 'string' && grade.toLowerCase().includes('mầm non')) {
    return `
  🎯 MỨC ĐỘ NLS PHÙ HỢP VỚI BẬC MẦM NON (${grade}):
  - Ưu tiên các hoạt động làm quen, nhận biết thiết bị và phương tiện công nghệ số (máy tính, máy tính bảng, màn hình tương tác) qua hình ảnh, âm thanh, bài hát, trò chơi tương tác trực quan đơn giản.
  - Hướng dẫn thói quen an toàn khi sử dụng thiết bị số (khoảng cách ngồi, thời gian sử dụng phù hợp, sự giám sát của người lớn).
  - Tích hợp phát triển tư duy nhận biết, sáng tạo cơ bản thông qua các ứng dụng/trò chơi giáo dục mầm non.`;
  }
  const numGrade = typeof grade === 'number' ? grade : (parseInt(String(grade).replace(/\D/g, '')) || 1);
  if (numGrade >= 1 && numGrade <= 3) {
    return `
  🎯 MỨC ĐỘ NLS PHÙ HỢP VỚI LỚP ${grade} (TIỂU HỌC — Mã Bậc CB1: Cơ bản 1):
  - CHỈ SỬ DỤNG Mã Bậc CB1 (Thực hiện tác vụ đơn giản dưới sự hướng dẫn trực tiếp)
  - Học sinh cần được hướng dẫn từng bước, thao tác đơn giản
  - Ví dụ phù hợp: Xem video học tập, quan sát hình ảnh số, thao tác cơ bản trên phần mềm giáo dục
  - TRÁNH: Các hoạt động yêu cầu tự tìm kiếm phức tạp, đánh giá độ tin cậy nguồn tin
  - Cú pháp Mã chỉ báo BẮT BUỘC: [CB1.<Miền>.<STT>] (Ví dụ: [CB1.1.1], [CB1.3.1])`;
  } else if (numGrade >= 4 && numGrade <= 5) {
    return `
  🎯 MỨC ĐỘ NLS PHÙ HỢP VỚI LỚP ${grade} (TIỂU HỌC — Mã Bậc CB2: Cơ bản 2):
  - SỬ DỤNG Mã Bậc CB2 (Tự chủ một phần), thực hiện các thao tác số quen thuộc
  - Học sinh có thể thực hiện tác vụ độc lập với hướng dẫn rõ ràng từ GV
  - Ví dụ phù hợp: Tìm kiếm thông tin đơn giản, sử dụng MTCT/phần mềm học tập, tạo sản phẩm số cơ bản
  - Cú pháp Mã chỉ báo BẮT BUỘC: [CB2.<Miền>.<STT>] (Ví dụ: [CB2.1.1], [CB2.2.1], [CB2.3.1])`;
  } else if (numGrade >= 6 && numGrade <= 7) {
    return `
  🎯 MỨC ĐỘ NLS PHÙ HỢP VỚI LỚP ${grade} (THCS — Mã Bậc TC1: Trung cấp 1):
  - SỬ DỤNG Mã Bậc TC1 (Tự chủ giải quyết vấn đề đơn giản theo quy trình rõ ràng)
  - Học sinh tự mình thực hiện tìm kiếm, hợp tác nhóm qua công cụ số theo quy trình
  - Ví dụ phù hợp: GeoGebra, Google Docs/Padlet nhóm, tìm kiếm tài liệu có định hướng
  - Cú pháp Mã chỉ báo BẮT BUỘC: [TC1.<Miền>.<STT>] (Ví dụ: [TC1.1.2], [TC1.5.2], [TC1.2.1])`;
  } else if (numGrade >= 8 && numGrade <= 9) {
    return `
  🎯 MỨC ĐỘ NLS PHÙ HỢP VỚI LỚP ${grade} (THCS — Mã Bậc TC2: Trung cấp 2):
  - SỬ DỤNG Mã Bậc TC2 (Độc lập thực hiện, mô tả và đánh giá quy trình xử lý số)
  - Học sinh độc lập tổ chức tìm kiếm, phân tích dữ liệu, đánh giá kết quả
  - Ví dụ phù hợp: Bảng tính Excel, hợp tác đa công cụ, kiểm chứng nguồn tin số
  - Cú pháp Mã chỉ báo BẮT BUỘC: [TC2.<Miền>.<STT>] (Ví dụ: [TC2.1.2], [TC2.3.1], [TC2.5.2])`;
  } else {
    return `
  🎯 MỨC ĐỘ NLS PHÙ HỢP VỚI LỚP ${grade} (THPT — Mã Bậc NC1: Nâng cao 1 theo Phụ lục CV 3456/BGDĐT-GDPT):
  - SỬ DỤNG Mã Bậc NC1 cho toàn bộ cấp THPT (Lớp 10, 11, 12) — TUYỆT ĐỐI KHÔNG dùng mã TC1/TC2 của THCS cho THPT, và KHÔNG dẫn TT 18/2026/TT-BGDĐT (khung của giáo viên).
  - Học sinh tự đề xuất giải pháp công nghệ, vận dụng linh hoạt phần mềm chuyên dụng, hợp tác nhóm chủ động và kiểm chứng/phản biện dữ liệu số & kết quả AI.
  - Ví dụ phù hợp: GeoGebra/Desmos/bảng tính Excel, lập trình/mô phỏng, thiết kế sản phẩm đa phương tiện, kiểm chứng nguồn tin & AI (kèm phương án dự phòng khi mất mạng).
  - Cú pháp Mã chỉ báo BẮT BUỘC: [NC1.<Miền>.<STT>] hoặc <Miền>.<Thành_phần>.NC1<chỉ_báo> (Ví dụ: [NC1.1.2], 1.2.NC1a, 5.2.NC1a)`;
  }
}

// Hàm phân tích đặc thù môn học và đưa ra hướng dẫn NLS phù hợp
function getSubjectGuidance(subject: Subject | string): string {
  switch (subject) {
    case Subject.TOAN:
      return `
📚 ĐẶC THÙ MÔN TOÁN - HƯỚNG DẪN NLS:
- ƯU TIÊN: Sử dụng công cụ tính toán và mô phỏng số (MTCT, GeoGebra, Excel, Desmos)
- CÁC NĂNG LỰC ƯU TIÊN: Miền 5 (Giải quyết vấn đề nhờ công nghệ số), Miền 1 (Khai thác dữ liệu), Miền 6 (Ứng dụng AI)
- VÍ DỤ: Vẽ đồ thị hàm số/hình học bằng GeoGebra, tính toán bằng MTCT, lập bảng số liệu Excel`;

    case Subject.VAN:
    case Subject.TIENG_VIET:
      return `
📚 ĐẶC THÙ MÔN ${subject.toUpperCase()} - HƯỚNG DẪN NLS:
- ƯU TIÊN: Khai thác thông tin, kiểm chứng nguồn dẫn chứng, sáng tạo nội dung số, giao tiếp hợp tác trực tuyến
- CÁC NĂNG LỰC ƯU TIÊN: Miền 1 (Tìm kiếm, đánh giá thông tin), Miền 2 (Chia sẻ, hợp tác), Miền 3 (Sáng tạo sản phẩm số), Miền 6 (AI)`;

    case Subject.KHTN:
    case Subject.KHOA_HOC:
    case Subject.TNXH:
    case Subject.LY:
    case Subject.HOA:
    case Subject.SINH:
      return `
📚 ĐẶC THÙ MÔN KHTN (${subject}) - HƯỚNG DẪN NLS:
- ƯU TIÊN: Mô phỏng thí nghiệm số, thu thập & xử lý dữ liệu, phân tích kết quả
- CÁC NĂNG LỰC ƯU TIÊN: Miền 5 (Công cụ giải quyết vấn đề), Miền 1 (Tìm kiếm, đánh giá dữ liệu), Miền 3 (Tạo sản phẩm số), Miền 6 (AI)`;

    case Subject.ANH:
      return `
📚 ĐẶC THÙ MÔN TIẾNG ANH - HƯỚNG DẪN NLS:
- ƯU TIÊN: Công cụ học ngôn ngữ số, giao tiếp trực tuyến, sáng tạo nội dung đa phương tiện
- CÁC NĂNG LỰC ƯU TIÊN: Miền 2 (Tương tác, hợp tác), Miền 1 (Tìm kiếm tài nguyên số), Miền 3 (Sáng tạo nội dung), Miền 6 (AI)`;

    case Subject.LS_DL:
    case Subject.SU:
    case Subject.DIA:
      return `
📚 ĐẶC THÙ MÔN KHXH (${subject}) - HƯỚNG DẪN NLS:
- ƯU TIÊN: Tìm kiếm tư liệu lịch sử/địa lý số, đánh giá nguồn tin, trình bày đa phương tiện (Infographic, bản đồ số)
- CÁC NĂNG LỰC ƯU TIÊN: Miền 1 (Tìm kiếm, đánh giá nguồn), Miền 2 (Chia sẻ), Miền 3 (Sáng tạo sản phẩm số), Miền 6 (AI)`;

    case Subject.TIN:
      return `
📚 ĐẶC THÙ MÔN TIN HỌC - HƯỚNG DẪN NLS:
- ƯU TIÊN: Lập trình, an toàn thông tin, giải quyết sự cố kỹ thuật, phát triển sản phẩm số
- CÁC NĂNG LỰC ƯU TIÊN: Miền 3 (Lập trình 3.4), Miền 4 (An toàn, bảo mật 4.1, 4.2), Miền 5 (Giải quyết lỗi 5.1), Miền 6 (Ứng dụng AI 6.2)`;

    case Subject.GDKTPL:
    case Subject.GDCD:
    case Subject.DAO_DUC:
      return `
📚 ĐẶC THÙ MÔN ${subject.toUpperCase()} - HƯỚNG DẪN NLS:
- ƯU TIÊN: Tham gia công dân số, văn hóa ứng xử mạng (Netiquette), bảo vệ quyền riêng tư và dữ liệu cá nhân
- CÁC NĂNG LỰC ƯU TIÊN: Miền 2 (Công dân số 2.3, Văn hóa mạng 2.5), Miền 4 (Bảo vệ dữ liệu 4.2), Miền 1 (Đánh giá tin giả 1.2), Miền 6 (Đánh giá AI 6.3)`;

    case Subject.GDQPAN:
      return `
📚 ĐẶC THÙ MÔN GDQP-AN - HƯỚNG DẪN NLS:
- ƯU TIÊN: An ninh mạng, bảo vệ thông tin quốc phòng, nhận diện thông tin xấu độc trên không gian mạng
- CÁC NĂNG LỰC ƯU TIÊN: Miền 4 (Bảo vệ thiết bị, dữ liệu 4.1, 4.2), Miền 2 (Trách nhiệm công dân 2.3), Miền 1 (Đánh giá thông tin 1.2)`;

    case Subject.GDDP:
      return `
📚 ĐẶC THÙ MÔN GIÁO DỤC ĐỊA PHƯƠNG - HƯỚNG DẪN NLS:
- ƯU TIÊN: Khai thác thông tin địa phương số hóa, sáng tạo nội dung quảng bá văn hóa, tạo bản đồ số
- CÁC NĂNG LỰC ƯU TIÊN: Miền 1 (Tìm kiếm thông tin 1.1), Miền 2 (Chia sẻ, hợp tác 2.2, 2.4), Miền 3 (Sáng tạo nội dung 3.1)`;

    case Subject.CONG_NGHE:
      return `
📚 ĐẶC THÙ MÔN CÔNG NGHỆ - HƯỚNG DẪN NLS:
- ƯU TIÊN: Thiết kế kỹ thuật số, mô phỏng quy trình công nghệ, giải quyết vấn đề
- CÁC NĂNG LỰC ƯU TIÊN: Miền 5 (Giải pháp công nghệ 5.2, 5.3), Miền 3 (Sáng tạo nội dung 3.1), Miền 4 (An toàn thiết bị 4.1)`;

    case Subject.THE_DUC:
      return `
📚 ĐẶC THÙ MÔN THỂ DỤC - HƯỚNG DẪN NLS:
- ƯU TIÊN: Theo dõi chỉ số sức khỏe số, học kỹ thuật qua video phân tích, bảo vệ sức khỏe khi dùng thiết bị số
- CÁC NĂNG LỰC ƯU TIÊN: Miền 4 (Bảo vệ sức khỏe 4.3), Miền 1 (Tìm kiếm thông tin 1.1), Miền 2 (Chia sẻ 2.2)`;

    case Subject.NQTN:
      return `
📚 ĐẶC THÙ MÔN NGHỆ THUẬT - HƯỚNG DẪN NLS:
- ƯU TIÊN: Sáng tạo nghệ thuật số, chia sẻ tác phẩm số, thực thi bản quyền tác giả
- CÁC NĂNG LỰC ƯU TIÊN: Miền 3 (Sáng tạo nội dung 3.1, Bản quyền 3.3), Miền 2 (Chia sẻ 2.2)`;

    case Subject.HDKH:
      return `
📚 ĐẶC THÙ MÔN HOẠT ĐỘNG TRẢI NGHIỆM - HƯỚNG DẪN NLS:
- ƯU TIÊN: Hợp tác nhóm trực tuyến, quản lý dự án số, giao tiếp mạng, tự đánh giá phát triển năng lực số
- CÁC NĂNG LỰC ƯU TIÊN: Miền 2 (Hợp tác 2.4, Tương tác 2.1), Miền 3 (Sáng tạo 3.1), Miền 5 (Tự đánh giá 5.4), Miền 6 (AI 6.2)`;

    default:
      return `
📚 HƯỚNG DẪN NLS CHO MÔN ${subject.toUpperCase()}:
- Tích hợp các năng lực số phù hợp với nội dung bài học môn ${subject}
- Ưu tiên các năng lực: Tìm kiếm thông tin, Sáng tạo nội dung, Hợp tác trực tuyến, Ứng dụng AI`;
  }
}
import { SYSTEM_INSTRUCTION, NLS_FRAMEWORK_DATA, SYSTEM_INSTRUCTION_ENGLISH, NLS_FRAMEWORK_DATA_ENGLISH, formatAIContentForPrompt, formatGDHNContentForPrompt, formatNLNNContentForPrompt } from "../constants";
import {
  INTEGRATED_CONTENT_DEFINITIONS,
  formatAdditionalIntegrationsForPrompt,
  formatAdditionalPPCTRules,
  getNLSProficiencyByGrade,
  getSelectedAdditionalIntegrationIds,
} from "./integratedContents";

export const generateNLSLessonPlan = async (
  info: LessonInfo,
  options: ProcessingOptions
): Promise<string> => {

  const provider: AiProvider = options.provider || apiKeyManager.getProvider();
  if (provider === 'gemini' && !getServerProxyStatus().checked) {
    await checkServerProxyAvailable();
  }

  const preferredKey =
    options.apiKey ||
    (provider === 'agent-platform'
      ? apiKeyManager.getAgentPlatformKey()
      : apiKeyManager.getActiveKey(options.selectedModel) || '') ||
    (typeof process !== 'undefined' ? process.env?.API_KEY || '' : '');

  const hasAnyKeyAccess =
    Boolean(preferredKey) ||
    (provider === 'gemini' && (apiKeyManager.getAllKeys().length > 0 || getServerProxyStatus().available));

  if (!hasAnyKeyAccess) {
    throw new Error("Missing API_KEY. Vui lòng nhập API Key trong phần cài đặt.");
  }

  const cleanLessonContent = compactWhitespaceForPrompt(info.content);
  const cleanDistributionContent = compactWhitespaceForPrompt(info.distributionContent);

  let distributionContext = "";
  if (cleanDistributionContent.length > 0) {
    distributionContext = `
      =========================================================
      🚨 QUY TẮC TỐI THƯỢNG (KHI CÓ PPCT - STRICT MODE):
      Người dùng ĐÃ CUNG CẤP nội dung Phân phối chương trình (PPCT).
      Đây là văn bản pháp quy, bạn phải tuân thủ TUYỆT ĐỐI các yêu cầu trích xuất cột tương ứng cho MỖI NĂNG LỰC ĐƯỢC TÍCH CHỌN:

      BƯỚC 1: Đọc tên bài học trong "NỘI DUNG GIÁO ÁN GỐC".
      BƯỚC 2: Tìm ĐÚNG HÀNG của bài học đó trong bảng PPCT.
      BƯỚC 3: Trích xuất NGUYÊN VĂN, CHÍNH XÁC nội dung từ từng cột năng lực tương ứng đối với các năng lực được tích chọn:

      ${(!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? `
      📌 1. TRÍCH XUẤT CỘT NĂNG LỰC SỐ (NLS - Mặc định luôn bật):
          - Với chế độ Toán KTD: bắt buộc tạo trước khối ===NLS_MỤC_TIÊU=== chứa TOÀN BỘ NLS nguyên văn của đúng hàng PPCT; sau đó chỉ phân bổ lại các mã trong danh mục này vào các khối hoạt động.
         - Tìm cột: "Năng lực số phát triển", "YCCĐ Năng lực số", "Năng lực số", "NLS", "Chỉ số NLS".
         - 🚨 CHÚ Ý QUAN TRỌNG: Cột "Năng lực số" trong PPCT thường chứa CẢ các chỉ số Năng lực số (NLS) VÀ các chỉ số Năng lực AI (Trí tuệ nhân tạo). Bạn BẮT BUỘC phải trích xuất TOÀN BỘ, ĐẦY ĐỦ VÀ NGUYÊN VĂN tất cả các nội dung, dòng, gạch đầu dòng, mã NLS và mã AI có trong cột này. TUYỆT ĐỐI KHÔNG BỎ SÓT bất kỳ chỉ số hay dòng nội dung nào trong cột Năng lực số!
         - Trích xuất NGUYÊN VĂN TOÀN BỘ mã và nội dung từ cột này của hàng bài học đó.

         🚨🚨🚨 NGUYÊN VĂN = COPY Y HỆT KÝ TỰ, KHÔNG THÊM KHÔNG BỚT 🚨🚨🚨
         "Nguyên văn" nghĩa là COPY CHÍNH XÁC từng ký tự trong ô PPCT, KHÔNG ĐƯỢC:
           ❌ Diễn giải lại (paraphrase)
           ❌ Mở rộng/thêm chi tiết
           ❌ Thêm mã phụ (ví dụ thêm [NC1.5.2] khi PPCT chỉ ghi 3.4NC1a)
           ❌ Viết lại dài hơn

         VÍ DỤ MINH HỌA:
         PPCT ghi: "3.4NC1a: Sử dụng MTCT để tính giá trị."
           ✅ ĐÚNG: <red>3.4NC1a: Sử dụng MTCT để tính giá trị.</red>
           ❌ SAI:  <red>[NC1.5.2] (3.4NC1a): Học sinh chủ động sử dụng máy tính cầm tay (MTCT) để kiểm tra, tính toán nhanh và chính xác các giá trị lượng giác...</red>

         PPCT ghi: "1.1NC1b: Tìm kiếm công thức, bảng giá trị nâng cao."
           ✅ ĐÚNG: <red>1.1NC1b: Tìm kiếm công thức, bảng giá trị nâng cao.</red>
           ❌ SAI:  <red>[NC1.1.1] (1.1NC1b): Học sinh có khả năng tìm kiếm và khai thác thông tin trên Internet về các công thức lượng giác nâng cao...</red>

         - Đưa vào Mục I. Mục tiêu Năng lực số:
           <red>4. Năng lực số (Nội dung trích xuất nguyên văn từ PPCT):</red>
           <red>- [COPY Y HỆT nội dung từ cột NLS trong PPCT — KHÔNG diễn giải, KHÔNG mở rộng]</red>
      ` : `
      ⚠️ CHẾ ĐỘ GIÁO DỤC HÒA NHẬP: KHÔNG trích xuất và KHÔNG sinh Năng lực số (NLS). Chỉ tập trung vào Giáo dục hòa nhập (GDHN).
      `}

      ${options.includeAICompetence ? `
      📌 2. TRÍCH XUẤT CỘT NĂNG LỰC TRÍ TUỆ NHÂN TẠO (AI):
         - Tìm cột riêng: "Năng lực Trí tuệ nhân tạo", "Năng lực AI", "YCCĐ Năng lực AI", "Trí tuệ nhân tạo", "AI", "Chỉ số AI" HOẶC CỘT GỘP "Năng lực AI – Năng lực Ngoại ngữ" / "Năng lực AI - Năng lực Ngoại ngữ".
         - NẾU TRONG PPCT CÓ CỘT NĂNG LỰC AI HOẶC CỘT GỘP AI & NGOẠI NGỮ:
           + Nếu là CỘT GỘP "Năng lực AI – Năng lực Ngoại ngữ": Trích xuất chính xác phần nội dung thuộc về AI (thường bắt đầu bằng "• AI", "AI [...]:", hoặc đoạn mô tả kỹ thuật prompt/AI).
           + Trích xuất NGUYÊN VĂN mã và nội dung từ cột này của bài học đó.
         - NẾU TRONG PPCT KHÔNG CÓ CỘT AI RIÊNG NHƯNG CỘT "NĂNG LỰC SỐ" CÓ CHỨA CÁC CHỈ SỐ AI (ví dụ mã AI, "AI:", hoặc nội dung trí tuệ nhân tạo): Trích xuất các chỉ số AI đó từ cột Năng lực số để đưa vào Mục tiêu Năng lực AI.
         - Đưa vào Mục I. Mục tiêu Năng lực AI:
           <blue>- Năng lực trí tuệ nhân tạo (AI) (Nội dung trích xuất nguyên văn từ PPCT):</blue>
           <blue>  + [Nội dung trích xuất phần AI nguyên văn từ PPCT]</blue>
         - NẾU TRONG PPCT KHÔNG CÓ CỘT AI VÀ CỘT NLS CŨNG KHÔNG CHỨA CHỈ SỐ AI / Ô ĐỂ TRỐNG: Mới tự động tra cứu từ Khung tham chiếu Năng lực AI (QĐ 2422/QĐ-BGDĐT & CV 5588/BGDĐT-GDPT) theo cấp lớp và môn học bên dưới.
      ` : ""}

      ${options.includeInclusionCompetence ? `
      📌 3. TRÍCH XUẤT CỘT GIÁO DỤC HÒA NHẬP (GDHN):
         - Tìm cột: "Giáo dục hòa nhập", "Năng lực hòa nhập", "YCCĐ GDHN", "GDHN", "Học sinh khuyết tật", "Hòa nhập".
         - NẾU TRONG PPCT CÓ CỘT GDHN: Trích xuất NGUYÊN VĂN nội dung từ cột GDHN của bài học đó.
           Đưa vào Mục I. Mục tiêu GDHN:
           <purple>- Đối với HS theo KHGDCN (Nội dung trích xuất nguyên văn từ PPCT):</purple>
           <purple>  + [Nội dung trích xuất nguyên văn từ cột GDHN trong PPCT]</purple>
         - NẾU TRONG PPCT KHÔNG CÓ CỘT GDHN HOẶC Ô NÀY ĐỂ TRỐNG: Mới dùng Khung tham chiếu Giáo dục hòa nhập theo loại khuyết tật bên dưới.
      ` : ""}

      ${options.includeForeignLanguage ? `
      📌 4. TRÍCH XUẤT CỘT NĂNG LỰC NGOẠI NGỮ (NLNN):
         - Tìm cột: "Năng lực Ngoại ngữ", "NLNN", "Tiếng Anh", "CLIL", "Foreign Language", "Ngoại ngữ" HOẶC CỘT GỘP "Năng lực AI – Năng lực Ngoại ngữ" / "Năng lực AI - Năng lực Ngoại ngữ".
         - NẾU TRONG PPCT CÓ CỘT NLNN HOẶC CỘT GỘP AI & NGOẠI NGỮ:
           + Nếu là CỘT GỘP "Năng lực AI – Năng lực Ngoại ngữ": Trích xuất chính xác phần nội dung thuộc về Ngoại ngữ (thường bắt đầu bằng "• Ngoại ngữ:", "Ngoại ngữ:", hoặc danh sách thuật ngữ tiếng Anh).
           + Trích xuất NGUYÊN VĂN các từ vựng/mục tiêu tiếng Anh từ cột này của bài học đó.
           Đưa vào Mục I. Mục tiêu NLNN:
           <green>- Năng lực ngoại ngữ (Nội dung trích xuất nguyên văn từ PPCT):</green>
           <green>  + [Nội dung trích xuất phần Ngoại ngữ nguyên văn từ PPCT]</green>
         - NẾU TRONG PPCT KHÔNG CÓ CỘT NLNN HOẶC Ô NÀY ĐỂ TRỐNG: Mới dùng Khung tham chiếu Năng lực Ngoại ngữ theo trình độ bên dưới.
      ` : ""}

      ${formatAdditionalPPCTRules(options)}

      📋 MẪU TRÍCH XUẤT NGUYÊN VĂN TỪ CÁC CỘT TRONG BẢNG PPCT:
      ${(!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? `
      * Trường hợp 1: Có các cột riêng biệt:
        | Tên bài | ... | Năng lực số | Năng lực AI | Giáo dục hòa nhập | Năng lực Ngoại ngữ |
        | Bài 17  | ... | 1.1NC1a: Tìm kiếm... | 11.C3.1: Sử dụng AI... | [GDHN.KT] Giao bài vừa sức... | [NLNN.A2] Vocabulary on environment... |

      * Trường hợp 2: Cột "Năng lực số" chứa CẢ chỉ số NLS VÀ chỉ số AI:
        | Tên bài | ... | Năng lực số phát triển |
        | Bài 17  | ... | - NLS [10.NC1.1]: Tìm kiếm và lựa chọn thông tin...\n- AI [10.C3.1]: Sử dụng AI tạo prompt tra cứu... |
        => QUY TẮC BẮT BUỘC: Phải trích xuất TOÀN BỘ cả NLS [10.NC1.1] và AI [10.C3.1] từ cột Năng lực số, CẤM bỏ sót bất kỳ dòng hay chỉ số AI nào nằm trong cột này.
      ` : `
      * Trường hợp GDHN: Chỉ trích xuất cột Giáo dục hòa nhập, KHÔNG trích xuất cột Năng lực số:
        | Tên bài | ... | Giáo dục hòa nhập | Năng lực AI | Năng lực Ngoại ngữ |
        | Bài 17  | ... | [GDHN.KT] Giao bài vừa sức... | 11.C3.1: Sử dụng AI... | [NLNN.A2] Vocabulary on environment... |
      `}

      * Trường hợp 3: Có CỘT GỘP "Năng lực AI – Năng lực Ngoại ngữ":
        | Tên bài | ... | Năng lực AI – Năng lực Ngoại ngữ (8) |
        | Bài 17  | ... | • AI [11.C3.1]: Sử dụng kỹ thuật đặt prompt tra cứu bảng giá trị lượng giác...\n• Ngoại ngữ: Đọc hiểu thuật ngữ (Trigonometric value, angle, radian, quadrant); nhập đúng |

        => QUY TẮC XỬ LÝ PHÂN TÁCH KHI CÓ CỘT GỘP AI & NGOẠI NGỮ:
        - Nếu GV chọn "Thêm năng lực trí tuệ nhân tạo (AI)": Trích xuất phần thuộc "• AI [...]: ..." đưa vào Mục tiêu NL AI màu xanh lam (<blue>...</blue>).
        - Nếu GV chọn "Thêm năng lực Ngoại ngữ": Trích xuất phần thuộc "• Ngoại ngữ: ..." đưa vào Mục tiêu NLNN màu xanh lục (<green>...</green>).
        - Nếu GV chọn CẢ HAI: Phân tách và đưa từng phần tương ứng vào đúng màu của mục tiêu đó.

      ⛔️ CÁC ĐIỀU CẤM (STRICTLY PROHIBITED):
      - CẤM TUYỆT ĐỐI việc tự ý thay đổi, cắt xén hay suy diễn lại nội dung đã có trong các cột năng lực của PPCT.
      - CẤM DIỄN GIẢI (PARAPHRASE): Không được viết lại nội dung PPCT bằng lời khác dù nghĩa tương đương.
      - CẤM MỞ RỘNG: Không được thêm chi tiết, ví dụ, mô tả dài hơn so với nguyên bản PPCT.
      - CẤM THÊM MÃ PHỤ: Không được thêm mã năng lực khung tham chiếu (ví dụ [NC1.5.2], [NC1.1.1]) khi PPCT chỉ ghi mã ngắn (3.4NC1a, 1.1NC1b). Chỉ dùng ĐÚNG mã có trong PPCT.
      ${(!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? `- CẤM BỎ SÓT bất kỳ chỉ số hay nội dung nào trong cột "Năng lực số" của PPCT (cột Năng lực số trong PPCT thường bao gồm cả các chỉ số NLS và chỉ số AI - phải trích xuất đầy đủ toàn bộ, không xén bớt).` : ``}
      - CẤM thay đổi mã số hay chữ ngữ của các cột năng lực trong PPCT.
      - CẤM THÊM bất kỳ năng lực nào KHÔNG CÓ trong PPCT vào giáo án. Số lượng năng lực trong giáo án phải BẰNG ĐÚNG số lượng năng lực trích xuất từ PPCT.
      - Tiến trình dạy học (các Hoạt động): CHỈ thiết kế các hoạt động xoay quanh các năng lực đã trích xuất từ PPCT của bài học đó. Không thiết kế hoạt động cho các năng lực nằm ngoài PPCT.
      ${(!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? `- Khi đã có PPCT: tuyệt đối không dùng Khung tham chiếu để bù cho cột NLS của đúng hàng bài học. Nếu ô/cột NLS trống thì ghi rõ "Không có NLS theo PPCT" và không sinh hoạt động NLS thay thế. Chỉ dùng Khung tham chiếu khi không tải PPCT.
      - CHỈ KHI KHÔNG CÓ PPCT mới được sáng tạo mô tả năng lực. Khi có PPCT, mọi nội dung NLS đều phải copy y hệt từ PPCT.` : `- CHẾ ĐỘ GDHN: KHÔNG trích xuất cột Năng lực số, KHÔNG sinh nội dung NLS. Chỉ tích hợp Giáo dục hòa nhập.`}

      📊 QUY TẮC KIỂM ĐỐI CHIẾU SỐ LƯỢNG (BẮT BUỘC):
      - Sau khi trích xuất, ĐẾM số lượng năng lực từ MỖI cột trong PPCT.
      - Số năng lực xuất hiện trong phần Mục tiêu và các Hoạt động của giáo án PHẢI BẰNG ĐÚNG số đã đếm.
      - Nếu PPCT ghi 2 năng lực NLS → giáo án chỉ có 2 năng lực NLS, KHÔNG ĐƯỢC 3 hoặc 4.
      - Nếu PPCT ghi 1 năng lực AI → giáo án chỉ có 1 năng lực AI, KHÔNG ĐƯỢC 2 hoặc 3.
      - VI PHẠM quy tắc này = giáo án SAI và không được chấp nhận.

      📝 HƯỚNG DẪN TÍCH HỢP NĂNG LỰC VÀO GIÁO ÁN (KẾT HỢP 2 CÁCH):
      Sau khi trích xuất NGUYÊN VĂN các năng lực từ PPCT:
      - PHÂN TÍCH giáo án gốc để xác định các Hoạt động đã có sẵn.

      🚨 NGUYÊN TẮC VÀNG KHI CÓ PPCT:
      Nội dung năng lực trong các Hoạt động PHẢI sử dụng ĐÚNG mã và mô tả từ PPCT.
      Ví dụ nếu PPCT ghi "3.4NC1a: Sử dụng MTCT để tính giá trị" thì trong hoạt động phải ghi:
        <red>- Sử dụng MTCT để tính giá trị (3.4NC1a).</red>
      KHÔNG ĐƯỢC ghi:
        <red>- Học sinh chủ động sử dụng máy tính cầm tay (MTCT) để kiểm tra, tính toán nhanh và chính xác các giá trị... (3.4NC1a).</red>

      - CÁCH 1 (ƯU TIÊN) — CẤY VÀO d) TỔ CHỨC THỰC HIỆN:
        Chèn nội dung năng lực VÀO BÊN TRONG mục d) Tổ chức thực hiện của Hoạt động ĐÃ CÓ SẴN.

        🔍 PHÂN LOẠI CẤU TRÚC d) TỔ CHỨC THỰC HIỆN:

        📌 TRƯỜNG HỢP A — d) có Bước 1, 2, 3, 4 (dạng văn bản, KHÔNG có bảng):
          Khi giáo án gốc viết d) Tổ chức thực hiện theo dạng:
            "Bước 1: Giao nhiệm vụ / Chuyển giao nhiệm vụ"
            "Bước 2: Thực hiện nhiệm vụ"
            "Bước 3: Báo cáo, thảo luận"
            "Bước 4: Kết luận, nhận định"
          → BẮT BUỘC dùng marker BƯỚC riêng cho từng bước:
            ===NLS_HOẠT_ĐỘNG_X_BƯỚC_1=== (chèn SAU nội dung Bước 1)
            ===NLS_HOẠT_ĐỘNG_X_BƯỚC_2=== (chèn SAU nội dung Bước 2)
            ===NLS_HOẠT_ĐỘNG_X_BƯỚC_3=== (nếu cần, chèn SAU Bước 3)
            ===NLS_HOẠT_ĐỘNG_X_BƯỚC_4=== (nếu cần, chèn SAU Bước 4)
          → KHÔNG dồn tất cả nội dung vào 1 marker chung.
          → Chỉ tạo marker Bước nào thực sự xuất hiện trong mục d) của hoạt động đó.
          → Nội dung chèn vào mỗi Bước phải PHÙ HỢP với nội dung bước tương ứng.
          → Ví dụ (khi PPCT ghi "3.4NC1a: Sử dụng MTCT để tính giá trị."):
            ===NLS_HOẠT_ĐỘNG_2_BƯỚC_1===
            <red>- GV hướng dẫn HS sử dụng MTCT để tính giá trị (3.4NC1a).</red>
            ===END===
            ===NLS_HOẠT_ĐỘNG_2_BƯỚC_2===
            <red>- HS thực hành sử dụng MTCT để tính giá trị (3.4NC1a).</red>
            ===END===

        📌 TRƯỜNG HỢP B — d) có bảng 2 cột (Chuyển giao / Thực hiện):
          → Dùng marker ===NLS_HOẠT_ĐỘNG_X_CHUYỂN_GIAO=== và ===NLS_HOẠT_ĐỘNG_X_THỰC_HIỆN===

        📌 TRƯỜNG HỢP C — d) không chia bước, không có bảng:
          → Dùng marker ===NLS_HOẠT_ĐỘNG_X_TỔ_CHỨC=== chung.

        ⚠️ X là SỐ HOẠT ĐỘNG đúng như tiêu đề giáo án gốc. Với hoạt động hai cấp, thay dấu chấm bằng gạch dưới (ví dụ: 2_1 cho Hoạt động 2.1).

      - CÁCH 2 — TẠO HOẠT ĐỘNG MỚI ĐỘC LẬP:
        Khi năng lực không khớp với hoạt động có sẵn hoặc cần nhấn mạnh rõ nét hơn.
        Hoạt động mới sẽ nằm NGAY DƯỚI các Hoạt động 1, 2, 3, 4 trong giáo án (như 1 hoạt động bổ sung).

      - MỤC TIÊU: đảm bảo CẢ GIÁO ÁN thể hiện RÕ NÉT các năng lực.
      - PHÂN BỔ ĐỀU: mỗi năng lực cấy vào hoạt động khác nhau, chọn phù hợp nhất.
      - SỐ LƯỢNG SECTION LINH HOẠT. GIỮ MỖI SECTION NGẮN GỌN: tối đa 15 dòng/section.

      NỘI DUNG PHÂN PHỐI CHƯƠNG TRÌNH (PPCT):
      ${cleanDistributionContent}
      =========================================================
      `;

  }

  // Determine if the subject is English to use English instructions
  const isEnglishSubject = info.subject === Subject.ANH;

  // Select appropriate framework and instructions based on subject
  const frameworkData = isEnglishSubject ? NLS_FRAMEWORK_DATA_ENGLISH : NLS_FRAMEWORK_DATA;
  const baseSystemInstruction = isEnglishSubject ? SYSTEM_INSTRUCTION_ENGLISH : SYSTEM_INSTRUCTION;
  const isBilingual = Boolean(options.bilingualMode && options.bilingualMode !== 'none');
  const usesSeparateFullBilingualPass = options.bilingualMode === 'full';
  const systemInstruction = isBilingual
    ? `${baseSystemInstruction}

QUY TẮC MỞ RỘNG CHO XML INJECTION:
- Chỉ trả về các khối nội dung MỚI cần chèn. Tuyệt đối không viết lại hoặc sửa giáo án gốc.
${usesSeparateFullBilingualPass
  ? '- KHÔNG tạo khối BI trong lượt này. Hệ thống sẽ dịch toàn bộ theo các lô neo XML riêng để tránh bị cắt mất phần III.'
  : '- Ngoài NLS/DC/AI, được phép trả khối bản dịch dạng ===BI_DOCX_P_XXXX=== ... ===END===. Mỗi khối BI chỉ chứa bản dịch tiếng Anh và phải dùng đúng mã neo XML trong yêu cầu.'}
- Không trả lời giải thích, không trả bản đồ nội dung, không đặt toàn bộ giáo án trong kết quả.`
    : baseSystemInstruction;

  // Lấy hướng dẫn mức độ NLS theo cấp lớp
  const gradeLevelGuidance = getGradeLevelGuidance(info.grade);

  // Lấy hướng dẫn đặc thù môn học
  const subjectGuidance = getSubjectGuidance(info.subject);

  // Database năng lực AI theo QĐ3439 - tra cứu chính xác theo lớp và môn
  const aiFrameworkData = formatAIContentForPrompt(info.grade, info.subject);

  // Thêm context về năng lực AI nếu được bật
  let aiCompetenceContext = "";
  if (options.includeAICompetence) {
    const hasDist = Boolean(info.distributionContent && info.distributionContent.trim().length > 0);
    aiCompetenceContext = `
    =========================================================
    🤖 YÊU CẦU TÍCH HỢP NĂNG LỰC TRÍ TUỆ NHÂN TẠO (AI) (Theo QĐ 2422/QĐ-BGDĐT ngày 18/8/2026 & CV 5588/BGDĐT-GDPT ngày 19/8/2026):

    ${hasDist ? `⚠️ NGHIÊM NGẶT KHI CÓ PPCT:
    - TRÍCH XUẤT NGUYÊN VĂN từ cột Năng lực AI/Trí tuệ nhân tạo trong file PPCT.
    - KHÔNG ĐƯỢC thêm bất kỳ năng lực AI nào ngoài những gì có trong PPCT.
    - Số lượng năng lực AI trong giáo án PHẢI BẰNG ĐÚNG số lượng trong cột AI của PPCT.
    - CHỈ sử dụng Khung chuẩn bên dưới nếu trong file PPCT KHÔNG CÓ cột AI hoặc ô ĐỂ TRỐNG!
` : `${aiFrameworkData}
`}
    📋 QUY TẮC PHÁP LÝ & ĐỊNH DẠNG MÃ CHỈ SỐ AI (QĐ 2422/QĐ-BGDĐT & CV 5588/BGDĐT-GDPT):
    - Căn cứ pháp lý hiện hành từ năm học 2026–2027 là QĐ 2422/QĐ-BGDĐT và CV 5588/BGDĐT-GDPT (TUYỆT ĐỐI không ghi khung thí điểm cũ 3439 hay "CV 3439").
    - Mã chỉ số Năng lực AI BẮT BUỘC tuân thủ cú pháp: [${info.grade}.<MÃ_CHỦ_ĐỀ>.<STT>] (hoặc trích xuất nguyên văn từ PPCT).
    - TẤT CẢ nội dung tích hợp Năng lực AI BẮT BUỘC nằm trong thẻ màu xanh lam: <blue>...</blue> (hiển thị MÀU XANH LAM).
    - Đảm bảo yêu cầu CV 5588: công cụ AI đã qua rà soát (hoặc sản phẩm AI do GV chuẩn bị/in sẵn, không yêu cầu HS dùng tài khoản cá nhân, bảo vệ dữ liệu cá nhân, có phương án dự phòng), có hoạt động HS phản biện/kiểm chứng kết quả AI và khai báo phần AI hỗ trợ.

    📍 VỊ TRÍ 1: PHẦN I. MỤC TIÊU (===AI_MỤC_TIÊU=== — NGAY SAU NLS)
      <blue>- Giáo dục AI lồng ghép (${hasDist ? "Nội dung trích xuất nguyên văn từ PPCT" : "Theo QĐ 2422/QĐ-BGDĐT & CV 5588/BGDĐT-GDPT"}):</blue>

    📍 VỊ TRÍ 2: CÁC HOẠT ĐỘNG DẠY HỌC (===AI_HOẠT_ĐỘNG_X_...=== — PHÂN BỔ ĐỘC LẬP)
    - NLS và NL AI phân bổ hợp lý, không lặp lại cùng một câu/hành động với Miền 6 của NLS.

    💡 GỢI Ý PROMPT AI CHO GIÁO VIÊN (KHI CÓ NĂNG LỰC AI):
    - Với mỗi năng lực AI, gợi ý 1 prompt mẫu cụ thể để GV tạo tình huống/bài giải mẫu cho HS kiểm chứng hoặc hỗ trợ dạy học.
    - Đặt trong phần d) Tổ chức thực hiện của hoạt động tương ứng: <blue>💡 Prompt gợi ý cho GV: "..."</blue>
    =========================================================
    `;
  }

  // Thêm context về Giáo dục hòa nhập (GDHN) nếu được bật
  let gdhnCompetenceContext = "";
  if (options.includeInclusionCompetence) {
    const hasDist = Boolean(info.distributionContent && info.distributionContent.trim().length > 0);
    const gdhnFrameworkData = formatGDHNContentForPrompt(
      info.grade,
      info.subject,
      options.inclusionDisabilityTypes,
      options.inclusionOtherDescription
    );
    gdhnCompetenceContext = `
    =========================================================
    ♿️ YÊU CẦU TÍCH HỢP GIÁO DỤC HÒA NHẬP THEO KHGDCN (Luật Giáo dục 2019 Điều 15; Luật NKT 2010 Điều 27–28; Thông tư 03/2018/TT-BGDĐT Điều 9 & Điều 11):

    ${hasDist ? "⚠️ LƯU Ý KHI CÓ PPCT: ƯU TIÊN TRÍCH XUẤT NGUYÊN VĂN từ cột Giáo dục hòa nhập / GDHN trong file PPCT nếu cột này tồn tại. Chỉ sử dụng Khung chuẩn dưới đây nếu trong PPCT không có cột GDHN hoặc ô để trống!\n" : ""}
    ${gdhnFrameworkData}

    📋 CÁCH ĐIỀU CHỈNH TRONG KHBD (3 VỊ TRÍ — KHÔNG TÁCH MỤC RIÊNG NGOÀI CẤU TRÚC, KHÔNG NÊU TÊN HAY CHẨN ĐOÁN):

    📍 VỊ TRÍ 1: MỤC I. MỤC TIÊU (===GDHN_MỤC_TIÊU===)
    <purple>- Đối với HS theo KHGDCN (TT 03/2018/TT-BGDĐT):</purple>
    <purple>  + [GDHN.KT] Nhận biết và thực hiện được yêu cầu trọng tâm vừa sức của bài học theo mục tiêu cá nhân trong KHGDCN.</purple>
    <purple>  + [GDHN.KN] Hợp tác cùng bạn đồng hành và phản hồi kết quả học tập bằng hình thức phù hợp.</purple>

    📍 VỊ TRÍ 2: MỤC II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU (===GDHN_THIẾT_BỊ_HỌC_LIỆU===)
    <purple>- Học liệu tiếp cận dành cho HS theo KHGDCN: Phiếu học tập chia nhỏ bước, chữ/hình/đồ thị in rõ ràng, đồ dùng trực quan và thêm thời gian hoàn thành.</purple>

    📍 VỊ TRÍ 3: MỤC III. TIẾN TRÌNH DẠY HỌC (===GDHN_HOẠT_ĐỘNG_X_...===)
    Chèn 2-3 vị trí hỗ trợ cụ thể trong các hoạt động dạy học:
    <purple>- [GDHN] Hỗ trợ HS theo KHGDCN: GV giao nhiệm vụ chia nhỏ bước, phân công bạn đồng hành hỗ trợ, cho phép hình thức trả lời thay thế và đánh giá theo tiêu chí KHGDCN.</purple>

    📝 QUY TẮC ĐỊNH DẠNG & BẢO MẬT (BẮT BUỘC):
    - Dùng thẻ <purple>...</purple> cho TẤT CẢ nội dung Giáo dục hòa nhập (hiển thị MÀU TÍM).
    - Chỉ dùng cụm từ "Đối với HS theo KHGDCN" / "HS theo KHGDCN", TUYỆT ĐỐI KHÔNG nêu tên riêng hay chẩn đoán bệnh lý/khuyết tật cụ thể vào văn bản giáo án.
    =========================================================
    `;
  }

  // Thêm context về Năng lực Ngoại ngữ (NLNN) nếu được bật
  let nlnnCompetenceContext = "";
  if (options.includeForeignLanguage && options.foreignLanguageLevel) {
    const hasDist = Boolean(info.distributionContent && info.distributionContent.trim().length > 0);
    const nlnnFrameworkData = formatNLNNContentForPrompt(info.grade, info.subject, options.foreignLanguageLevel);
    nlnnCompetenceContext = `
    =========================================================
    🌐 YÊU CẦU TÍCH HỢP NĂNG LỰC NGOẠI NGỮ (NLNN) — Trình độ ${options.foreignLanguageLevel}:
    (Theo QĐ 2371/QĐ-TTg & Phương pháp CLIL)

    ${hasDist ? "⚠️ LƯU Ý KHI CÓ PPCT: ƯU TIÊN TRÍCH XUẤT NGUYÊN VĂN từ cột Năng lực Ngoại ngữ / NLNN trong file PPCT nếu cột này tồn tại. Chỉ sử dụng Khung chuẩn dưới đây nếu trong PPCT không có cột NLNN hoặc ô để trống!\n" : ""}
    ${nlnnFrameworkData}

    📋 CÁCH TÍCH HỢP NỘI DUNG NLNN VÀO GIÁO ÁN (4 VỊ TRÍ):

    📍 VỊ TRÍ 1: MỤC I. MỤC TIÊU
    <green>- Năng lực ngoại ngữ (Tiếng Anh chuyên ngành — Trình độ ${options.foreignLanguageLevel}):</green>
    <green>  + [NLNN.${options.foreignLanguageLevel}] Nhận biết, phát âm chuẩn và hiểu nghĩa các thuật ngữ ${info.subject} cốt lõi bằng tiếng Anh.</green>

    📍 VỊ TRÍ 2: MỤC II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU
    <green>- Học liệu Năng lực Ngoại ngữ: Bảng từ khóa song ngữ (Word Bank), phiếu học tập song ngữ Anh-Việt.</green>

    📍 VỊ TRÍ 3: HOẠT ĐỘNG KHỞI ĐỘNG
    <green>- [NLNN.${options.foreignLanguageLevel}] GV giới thiệu Hộp từ vựng (Word Bank) gồm 4-6 thuật ngữ tiếng Anh cốt lõi; phát âm mẫu và cho HS đọc đồng thanh.</green>

    📍 VỊ TRÍ 4: CÁC HOẠT ĐỘNG KHÁC (Hình thành kiến thức, Luyện tập, Vận dụng)
    <green>- [NLNN.${options.foreignLanguageLevel}] Chú thích thuật ngữ tiếng Anh bên cạnh khái niệm mới; bài tập song ngữ Anh-Việt.</green>

    📝 QUY TẮC ĐỊNH DẠNG (BẮT BUỘC):
    - Dùng thẻ <green>...</green> cho TẤT CẢ nội dung Năng lực Ngoại ngữ (hiển thị MÀU XANH LỤC).
    - Mã chỉ số: [NLNN.${options.foreignLanguageLevel}] trước mỗi nội dung NLNN.
    - NGUYÊN TẮC: Kiến thức bộ môn là trung tâm, tiếng Anh chỉ là công cụ hỗ trợ.
    =========================================================
    `;
  }

  // Thêm context cho chế độ Toán KTD nếu được bật
  let mathKTDContext = "";
  if (options.includeMathKTD) {
    mathKTDContext = `
    =========================================================
    📐 CHẾ ĐỘ TOÁN KTD — TÍCH HỢP NLS VÀO Ô BẢNG d) TỔ CHỨC THỰC HIỆN:

    Khi chế độ Toán KTD được bật, nội dung NLS sẽ được CHÈN TRỰC TIẾP VÀO CUỐI Ô BẢNG có sẵn
    trong mục d) Tổ chức thực hiện. KHÔNG tạo bảng mới, KHÔNG tạo cột mới.

    📋 CÁCH HOẠT ĐỘNG:
    Bảng gốc trong giáo án đã có sẵn 2 cột:
    | Chuyển giao | - GV giao nhiệm vụ cho HS... |
    | Thực hiện   | - HS tiếp nhận nhiệm vụ...   |
    | Báo cáo thảo luận | - Đại diện nhóm...    |
    | Đánh giá, nhận xét | - GV nhận xét...     |

    → Nội dung NLS sẽ được THÊM VÀO CUỐI ô bên phải (cột nội dung) của hàng "Chuyển giao" và "Thực hiện".
    → Kết quả sau khi chèn:
    | Chuyển giao | - GV giao nhiệm vụ cho HS...<br><red>- Hướng dẫn HS dùng MTCT... (3.4NC1a).</red> |
    | Thực hiện   | - HS tiếp nhận nhiệm vụ...<br><red>- HS thực hành bấm phím CALC... (3.4NC1a).</red> |

    📌 MARKER SỬ DỤNG:
    - Để chèn vào ô "Chuyển giao" của Hoạt động X: ===NLS_HOẠT_ĐỘNG_X_CHUYỂN_GIAO===
    - Để chèn vào ô "Thực hiện" của Hoạt động X: ===NLS_HOẠT_ĐỘNG_X_THỰC_HIỆN===
     - Nếu mục d) có Bước 1, 2, 3, 4, phải sinh marker riêng cho từng bước: ===NLS_HOẠT_ĐỘNG_X_BƯỚC_1===, ===NLS_HOẠT_ĐỘNG_X_BƯỚC_2===, ===NLS_HOẠT_ĐỘNG_X_BƯỚC_3===, ===NLS_HOẠT_ĐỘNG_X_BƯỚC_4===. Không dồn nội dung các bước vào marker hoạt động chung.
     - Marker Bước phải bám đúng số hoạt động trong tiêu đề giáo án; chỉ tạo Bước nào thực sự xuất hiện trong mục d) của hoạt động đó.
    - X là SỐ HOẠT ĐỘNG đúng như tiêu đề giáo án gốc. Với hoạt động hai cấp, thay dấu chấm bằng gạch dưới, ví dụ: ===NLS_HOẠT_ĐỘNG_2_1_CHUYỂN_GIAO=== hoặc ===NLS_HOẠT_ĐỘNG_3_4_THỰC_HIỆN===.
    - Chỉ tạo marker cho hoạt động thực sự có bảng d) Tổ chức thực hiện chứa hàng "Chuyển giao" và/hoặc "Thực hiện" trong giáo án gốc.

    📝 VÍ DỤ OUTPUT ĐÚNG (giả sử PPCT ghi "3.4NC1a: Sử dụng MTCT để tính giá trị."):
    ===NLS_HOẠT_ĐỘNG_1_CHUYỂN_GIAO===
    <red>- Sử dụng MTCT để tính giá trị (3.4NC1a).</red>
    ===END===

    ===NLS_HOẠT_ĐỘNG_1_THỰC_HIỆN===
    <red>- HS thực hành sử dụng MTCT để tính giá trị (3.4NC1a).</red>
    ===END===

    ❌ VÍ DỤ SAI (mở rộng nội dung PPCT):
    <red>- Hướng dẫn HS sử dụng MTCT (chức năng CALC/Table) để kiểm tra nhanh tính đúng sai của mệnh đề chứa biến với các giá trị cụ thể (3.4NC1a).</red>
    → SAI vì PPCT chỉ ghi "Sử dụng MTCT để tính giá trị" nhưng AI đã mở rộng thành câu dài hơn.

    📌 QUY TẮC BẮT BUỘC CHO CHẾ ĐỘ TOÁN KTD:
    1. Với bảng 2 cột: CHỈ chèn vào hàng "Chuyển giao" và "Thực hiện". KHÔNG chèn vào "Báo cáo thảo luận" hay "Đánh giá".
    2. Mỗi nội dung NLS PHẢI kèm chú thích MỞ NGOẶC chỉ số NLS đã trích xuất từ PPCT.
       Ví dụ: <red>- Sử dụng MTCT để tính giá trị (3.4NC1a).</red>
    3. Nội dung NLS phải PHÙ HỢP với nội dung hoạt động gốc, CƠ BẢN và THỰC TẾ.
    4. ĐÚNG, ĐỦ: chỉ sinh các NLS đã trích xuất từ PPCT, KHÔNG phát sinh NLS ngoài luồng.
    5. TẤT CẢ nội dung NLS phải nằm trong thẻ <red>...</red> (hiển thị MÀU ĐỎ, font Times New Roman).
    6. Phân bổ ĐỀU các chỉ số NLS vào các Hoạt động khác nhau — mỗi Hoạt động tích hợp 1-2 chỉ số.
    7. KHÔNG tạo Hoạt động NLS riêng biệt — chỉ dùng marker CHUYỂN_GIAO/THỰC_HIỆN (khi d) có bảng) hoặc BƯỚC_1..4 (khi d) có Bước dạng văn bản).
    8. VẪN sinh ===NLS_MỤC_TIÊU=== cho phần I. Mục tiêu như bình thường; khối này phải liệt kê ĐẦY ĐỦ, NGUYÊN VĂN (COPY Y HỆT) toàn bộ NLS của đúng hàng PPCT, để làm danh mục đối chiếu cho các hoạt động.
    9. Bước 1-4 phải bám đúng nội dung từng bước trong giáo án; phân bổ nội dung vào bước phù hợp, không dồn toàn bộ lên đầu mục d).
    10. MỖI dòng NLS trong hoạt động phải kết thúc bằng chú thích trong ngoặc theo đúng mã NLS đã trích xuất từ PPCT, ví dụ: (3.4NC1a). Không dùng mã tự tạo, không bỏ chú thích.
    11. 🚨 MÔ TẢ NĂNG LỰC TRONG HOẠT ĐỘNG PHẢI DÙNG ĐÚNG CÂU CHỮ TỪ PPCT. Không được diễn giải, mở rộng, hay viết lại. CHỈ KHI KHÔNG CÓ PPCT mới được sáng tạo mô tả.
    12. MỌI biểu thức Toán học phải được nhận dạng và viết bằng LaTeX chuẩn, bọc trong dấu $ ở cả giữa dòng và dòng riêng; không chuyển sang Unicode, MathML, OMML, Equation hoặc ảnh nếu LaTeX biểu diễn được.
    =========================================================
    `;
  }

  const additionalIntegrationsContext = formatAdditionalIntegrationsForPrompt(info, options);
  const selectedAdditionalIds = getSelectedAdditionalIntegrationIds(options);
  const selectedAdditionalDefs = selectedAdditionalIds.map(
    (id) => INTEGRATED_CONTENT_DEFINITIONS.find((d) => d.id === id)!
  );

  const activeXmlPrefixes: string[] = [];
  if (!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) {
    activeXmlPrefixes.push('NLS_', 'DC_');
  }
  if (options.includeAICompetence) activeXmlPrefixes.push('AI_');
  if (options.includeInclusionCompetence) activeXmlPrefixes.push('GDHN_');
  if (options.includeForeignLanguage) activeXmlPrefixes.push('NLNN_');
  for (const def of selectedAdditionalDefs) {
    activeXmlPrefixes.push(`${def.prefix}_`);
  }
  if (!usesSeparateFullBilingualPass && options.bilingualMode === 'partial') {
    activeXmlPrefixes.push('BI_');
  }
  const allowedPrefixesVi = activeXmlPrefixes.join(', ');
  const allowedPrefixesEn = activeXmlPrefixes.join(', ');
  const nlsLevelInfo = getNLSProficiencyByGrade(info.grade);

  const bilingualContext = getBilingualContext(
    usesSeparateFullBilingualPass ? 'none' : options.bilingualMode,
    options.bilingualSection,
    options.docxAnchors
  );

  const qualityControlContext = `
    =========================================================
    KIỂM ĐỊNH CHẤT LƯỢNG TRƯỚC KHI TRẢ KẾT QUẢ (THỰC HIỆN THẦM, KHÔNG IN BẢNG KIỂM):
    - Không chép lại, sửa, xóa hoặc rút gọn bất kỳ nội dung nào của giáo án gốc; chỉ tạo nội dung mới cần chèn.
    - Mọi nội dung bổ sung phải bám đúng tên bài, môn ${info.subject}, lớp ${info.grade} và dữ liệu PPCT (nếu có).
    - Nội dung bổ sung cho hoạt động phải rõ nhiệm vụ, sản phẩm và cách tổ chức; không làm thay đổi nhiệm vụ/sản phẩm gốc.
    - Kiểm tra năng lực được gắn đúng hoạt động và đúng mã section để hệ thống XML chèn đúng vị trí.
    ${info.subject === Subject.TOAN ? `- Riêng môn Toán: công thức phải ở dạng LaTeX; có ví dụ giải mẫu phù hợp, bài tập luyện tập/vận dụng và đáp án hoặc hướng dẫn giải chính xác.` : ''}
    - Nếu bật song ngữ, kiểm tra hai bản Việt - Anh tương đương ý nghĩa và giữ nguyên công thức, mã năng lực, đơn vị đo.
    ${info.distributionContent?.trim() ? `
    🔒 KIỂM TRA ĐỐI CHIẾU PPCT (BẮT BUỘC KHI CÓ PPCT):
    - ĐẾM số năng lực NLS trong giáo án → phải BẰNG ĐÚNG số năng lực NLS trong cột PPCT.
    - ĐẾM số năng lực AI trong giáo án → phải BẰNG ĐÚNG số năng lực AI trong cột PPCT.
    - ĐẾM số năng lực NLNN trong giáo án → phải BẰNG ĐÚNG số năng lực NLNN trong cột PPCT.
    - ĐẾM số năng lực GDHN trong giáo án → phải BẰNG ĐÚNG số năng lực GDHN trong cột PPCT.
    - Nếu phát hiện THỪA hoặc THIẾU → XÓA/BỔ SUNG cho khớp trước khi trả kết quả.
    - KHÔNG ĐƯỢC sáng tạo thêm năng lực ngoài PPCT dưới BẤT KỲ lý do nào.
    - Số HOẠT ĐỘNG được linh hoạt nhưng số NĂNG LỰC phải chính xác theo PPCT.
    ` : ''}
    ⚠️ TỐI ƯU TOKEN:
    - Giữ mỗi section ngắn gọn, tối đa 15 dòng/section.
    - Ưu tiên chất lượng hơn số lượng: 3 hoạt động chất lượng tốt hơn 6 hoạt động sơ sài.
    - Không lặp lại nội dung giữa các section.
    =========================================================`;

  // Bước lập bản đồ được thực hiện trực tiếp trong pha suy luận nội bộ (thinking) của 1 lượt streaming duy nhất
  // nhằm cắt giảm ~50% thời gian chờ, tránh gửi lặp toàn bộ giáo án + PPCT 2 lần và tránh chạm hạn mức RPM/TPM.
  const contentMapContext = `
    =========================================================
    QUY TRÌNH LẬP BẢN ĐỒ THẦM TRƯỚC KHI VIẾT (THỰC HIỆN TRONG SUY LUẬN, KHÔNG IN JSON RA ĐẦU RA):
    1. Xác định đầy đủ cấu trúc giáo án gốc (Mục I, II, III và từng Hoạt động 1, 2, 3, 4... kể cả hoạt động 2 cấp 2.1, 3.4 và cấu trúc mục d) là Bước 1..4 hay bảng 2 cột Chuyển giao/Thực hiện).
    2. ${cleanDistributionContent ? 'Tìm ĐÚNG hàng của bài học trong PPCT và trích xuất NGUYÊN VĂN 100% các cột năng lực được bật; kiểm đếm chính xác số lượng.' : 'Chọn các năng lực cốt lõi phù hợp nhất theo khối lớp và đặc thù môn học.'}
    3. Ánh xạ từng năng lực vào đúng marker XML Injection phù hợp, phân bổ đều giữa các hoạt động rồi xuất NGAY các khối ===...=== ... ===END===.
    =========================================================`;

  options.onStageChange?.('generation');

  // User prompt - use English for English subject, Vietnamese for others
  const userPrompt = isEnglishSubject ? `
    ${(!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? `DIGITAL COMPETENCE FRAMEWORK REFERENCE DATA (Only use when NO PPCT file is provided or to understand competence codes in PPCT):
    ${frameworkData}` : `NOTE: INCLUSIVE EDUCATION MODE IS ACTIVE. Do NOT generate Digital Competence (NLS) content. Only generate Inclusive Education (GDHN) content.`}

    LESSON PLAN INPUT INFORMATION:
    - Subject: ${info.subject}
    - Grade: ${info.grade}
    ${gradeLevelGuidance}
    ${subjectGuidance}
    
    ${distributionContext}
    ${aiCompetenceContext}
    ${gdhnCompetenceContext}
    ${nlnnCompetenceContext}
    ${additionalIntegrationsContext}
    ${mathKTDContext}
    ${bilingualContext}
    ${contentMapContext}
    ${qualityControlContext}

    PROCESSING REQUIREMENTS:
    ${options.analyzeOnly ? "- Analyze only and return only the required insertion sections." : (options.includeInclusionCompetence ? (options.includeDigitalCompetenceWithInclusion ? "- CREATE NEW DIGITAL COMPETENCE (NLS) AND INCLUSIVE EDUCATION (GDHN) INSERTIONS for suitable teaching activities; never rewrite the original lesson plan." : "- CREATE ONLY NEW INCLUSIVE EDUCATION (GDHN) INSERTIONS for suitable teaching activities; DO NOT create any Digital Competence (NLS) content; never rewrite the original lesson plan.") : "- CREATE ONLY NEW DIGITAL-COMPETENCE INSERTIONS for suitable teaching activities; never rewrite the original lesson plan.")}
    ${options.detailedReport ? "- Include a detailed explanation table of selected competence codes at the end." : ""}
    ${options.includeAICompetence ? "- INTEGRATE AI COMPETENCE into the lesson plan using <blue>...</blue> tags for AI competence content (display in blue color)." : ""}
    ${options.includeInclusionCompetence ? "- INTEGRATE INCLUSIVE EDUCATION (GDHN) content into the lesson plan using <purple>...</purple> tags (display in purple color)." : ""}
    ${options.includeForeignLanguage ? "- INTEGRATE FOREIGN LANGUAGE COMPETENCE (NLNN) content using <green>...</green> tags (display in green color)." : ""}
    
    FORMAT REQUIREMENTS (MANDATORY):
    1. ORIGINAL CONTENT: Do not repeat, edit, delete, summarize, or reorganize any original content.
    2. XML INSERTION BLOCKS: Return only blocks whose markers start with ${allowedPrefixesEn} and end with ===END===.
    ${!options.includeInclusionCompetence ? '3. DC ADDITIONS: Use <red>...</red> tags to mark digital competence content in red.' : options.includeDigitalCompetenceWithInclusion ? '3. INCLUSIVE EDUCATION WITH NLS MODE: Generate both NLS/DC blocks using <red>...</red> tags and GDHN blocks using <purple>...</purple> tags.' : '3. INCLUSIVE EDUCATION MODE: Do NOT generate any NLS/DC blocks. Only generate GDHN blocks using <purple>...</purple> tags.'}
    ${options.includeAICompetence ? "4. AI COMPETENCE: Use <blue>...</blue> tags to mark AI competence content in BLUE color." : ""}
    ${options.includeInclusionCompetence ? "5. INCLUSIVE EDUCATION (GDHN): Use <purple>...</purple> tags to mark inclusive education content in PURPLE color." : ""}
    ${options.includeForeignLanguage ? "6. FOREIGN LANGUAGE (NLNN): Use <green>...</green> tags to mark foreign language competence content in GREEN color." : ""}
    
    NOTE ON ACTIVITY INTEGRATION (WHEN PPCT IS PROVIDED):
    ${(!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? '- When PPCT is provided, teaching activities must use only the exact digital competencies copied from the matching PPCT row. If the matching NLS cell is empty, do not invent or substitute competencies from a framework.' : '- When PPCT is provided, teaching activities must use only the inclusive-education content copied from the matching GDHN row. Do not generate Digital Competence (NLS) content.'}
    
    OUTPUT FORMAT:
    - Return ONLY insertion sections. Never return the entire lesson plan.
    
    ORIGINAL LESSON PLAN CONTENT:
    ${cleanLessonContent}
  ` : `
    ${(!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? `DỮ LIỆU THAM CHIẾU KHUNG NĂNG LỰC SỐ (Chỉ sử dụng khi KHÔNG CÓ file PPCT hoặc để hiểu rõ mã năng lực trong PPCT):
    ${frameworkData}` : `⚠️ CHẾ ĐỘ GIÁO DỤC HÒA NHẬP ĐANG BẬT: KHÔNG sinh Năng lực số (NLS). Chỉ tập trung tạo nội dung Giáo dục hòa nhập (GDHN).`}

    THÔNG TIN GIÁO ÁN ĐẦU VÀO:
    - Môn học: ${info.subject}
    - Khối lớp: ${info.grade}
    ${gradeLevelGuidance}
    ${subjectGuidance}
    
    ${distributionContext}
    ${aiCompetenceContext}
    ${gdhnCompetenceContext}
    ${nlnnCompetenceContext}
    ${additionalIntegrationsContext}
    ${mathKTDContext}
    ${bilingualContext}
    ${contentMapContext}
    ${qualityControlContext}

    YÊU CẦU XỬ LÝ NỘI DUNG:
    ${options.analyzeOnly ? "- Chỉ phân tích và trả về các section cần chèn." : (options.includeInclusionCompetence ? (options.includeDigitalCompetenceWithInclusion ? "- TẠO CẢ NỘI DUNG NĂNG LỰC SỐ (NLS) VÀ GIÁO DỤC HÒA NHẬP (GDHN) MỚI để chèn vào hoạt động phù hợp; tuyệt đối không viết lại giáo án gốc." : "- CHỈ TẠO NỘI DUNG GIÁO DỤC HÒA NHẬP (GDHN) MỚI để chèn vào hoạt động phù hợp; KHÔNG tạo nội dung Năng lực số (NLS); tuyệt đối không viết lại giáo án gốc.") : "- CHỈ TẠO NỘI DUNG NĂNG LỰC SỐ MỚI để chèn vào hoạt động phù hợp; tuyệt đối không viết lại giáo án gốc.")}
    ${options.detailedReport ? "- Kèm theo bảng giải thích chi tiết mã năng lực đã chọn ở cuối bài." : ""}
    ${options.includeAICompetence ? "- TÍCH HỢP NĂNG LỰC TRÍ TUỆ NHÂN TẠO vào giáo án, dùng thẻ <blue>...</blue> để đánh dấu nội dung năng lực AI dạng [${info.grade}.C3.1] (hiển thị MÀU XANH LAM)." : ""}
    ${options.includeInclusionCompetence ? "- TÍCH HỢP GIÁO DỤC HÒA NHẬP (GDHN) cho học sinh khuyết tật, dùng thẻ <purple>...</purple> để đánh dấu nội dung GDHN (hiển thị MÀU TÍM)." : ""}
    ${options.includeForeignLanguage ? "- TÍCH HỢP NĂNG LỰC NGOẠI NGỮ (NLNN) vào giáo án, dùng thẻ <green>...</green> để đánh dấu nội dung NLNN dạng [NLNN." + (options.foreignLanguageLevel || 'A1') + "] (hiển thị MÀU XANH LỤC)." : ""}
    ${selectedAdditionalDefs.map((def) => `- TÍCH HỢP ${def.shortTitle.toUpperCase()} vào giáo án (mục tiêu + hoạt động tương ứng), dùng marker bắt đầu bằng ${def.prefix}_ và thẻ <${def.colorTag}>...</${def.colorTag}> (${def.colorLabelVi}).`).join('\n    ')}
    ${!cleanDistributionContent && (!options.includeInclusionCompetence || options.includeDigitalCompetenceWithInclusion) ? `
    ⚠️ QUAN TRỌNG — KHÔNG CÓ PPCT (ÁP DỤNG KHUNG TT 02/2025/TT-BGDĐT & CV 3456/BGDĐT-GDPT):
    - BẮT BUỘC sử dụng đúng Mã Bậc ${nlsLevelInfo.code} (${nlsLevelInfo.name} — ${nlsLevelInfo.gradeRangeLabel}) cho khối lớp ${info.grade}; tuyệt đối không ghi nhầm bậc của cấp học khác và không dẫn TT 18/2026/TT-BGDĐT.
    - Ghi rõ số + tên năng lực thành phần + mã chỉ báo bậc ${nlsLevelInfo.code} kèm hành động cụ thể của HS (ví dụ: [${nlsLevelInfo.code}.1.2] hoặc 1.2.${nlsLevelInfo.code}a).
    - Ví dụ đúng: <red>+ 1.2.${nlsLevelInfo.code}a — Đánh giá dữ liệu, thông tin và nội dung số: HS đối chiếu, kiểm chứng độ tin cậy của dữ liệu bài học.</red>
    - Ví dụ SAI (thiếu mã/bậc): <red>+ HS sử dụng công cụ số để tính toán.</red> ← KHÔNG CHẤP NHẬN!
    - Chọn 1-3 năng lực thành phần có địa chỉ tự nhiên nhất từ 24 năng lực thành phần của Khung NLS và gắn hoạt động + sản phẩm thật ở Mục III.` : ""}
    
    YÊU CẦU VỀ ĐỊNH DẠNG (BẮT BUỘC):
    1. NỘI DUNG GỐC: Không lặp lại, chỉnh sửa, xóa, tóm tắt hoặc sắp xếp lại bất kỳ nội dung gốc nào.
    2. KHỐI XML INJECTION: Chỉ trả về các khối có marker bắt đầu bằng ${allowedPrefixesVi} và kết thúc bằng ===END===.
    - YÊU CẦU QUAN TRỌNG NHẤT: Mọi công thức Toán phải dùng LaTeX bọc trong $...$; ví dụ $x^2+2x+1=0$, $\frac{a+b}{c}$, $\sqrt{x^2+1}$, $\overrightarrow{AB}$, $\triangle ABC$, $\mathbb{R}$, $x\in[1;+\infty)$. Công thức giữa dòng phải giữ đúng vị trí trong câu.
    3. TOÁN HỌC BỔ SUNG: Công thức mới phải viết dạng LaTeX trong dấu $. Ví dụ: $x^2$. Không mô phỏng lại công thức MathType có sẵn.
    ${!options.includeInclusionCompetence ? '4. NLS BỔ SUNG: Dùng thẻ <red>...</red> để đánh dấu màu đỏ cho nội dung Năng lực số.' : options.includeDigitalCompetenceWithInclusion ? '4. CHẾ ĐỘ GDHN CÓ TÍCH HỢP NLS: Tạo cả khối NLS/DC dùng thẻ <red>...</red> và khối GDHN dùng thẻ <purple>...</purple>.' : '4. CHẾ ĐỘ GDHN KHÔNG TÍCH HỢP NLS: KHÔNG tạo khối NLS/DC. Chỉ tạo khối GDHN dùng thẻ <purple>...</purple>.'}
    ${options.includeAICompetence ? "5. NĂNG LỰC AI (QĐ 2422 & CV 5588): Dùng thẻ <blue>...</blue> để đánh dấu nội dung năng lực AI dạng [" + info.grade + ".C3.1] - HIỂN THỊ MÀU XANH LAM." : ""}
    ${options.includeInclusionCompetence ? "6. GIÁO DỤC HÒA NHẬP (TT 03/2018 - KHGDCN): Dùng thẻ <purple>...</purple> để đánh dấu nội dung 'Đối với HS theo KHGDCN' - HIỂN THỊ MÀU TÍM." : ""}
    ${options.includeForeignLanguage ? "7. NĂNG LỰC NGOẠI NGỮ (NLNN): Dùng thẻ <green>...</green> để đánh dấu nội dung Năng lực Ngoại ngữ dạng [NLNN." + (options.foreignLanguageLevel || 'A1') + "] - HIỂN THỊ MÀU XANH LỤC." : ""}
    ${selectedAdditionalDefs.map((def, i) => `${8 + i}. ${def.shortTitle.toUpperCase()}: Dùng marker ${def.prefix}_ và thẻ <${def.colorTag}>...</${def.colorTag}> - HIỂN THỊ ${def.colorLabelVi.toUpperCase()}.`).join('\n    ')}
    
    LƯU Ý VỀ TÍCH HỢP HOẠT ĐỘNG (KHI CÓ PPCT):
    ${!options.includeInclusionCompetence ? '- Khi có PPCT, các hoạt động dạy học chỉ được thiết kế xoay quanh các năng lực số nguyên văn đã trích xuất từ đúng hàng PPCT; nếu ô NLS trống thì không sinh hoạt động NLS thay thế.' : options.includeDigitalCompetenceWithInclusion ? '- CHẾ ĐỘ GDHN CÓ TÍCH HỢP NLS: Khi có PPCT, tích hợp đồng thời NLS nguyên văn từ cột Năng lực số và nội dung GDHN từ cột Giáo dục hòa nhập của đúng hàng PPCT. Nếu ô NLS trống thì không tự sinh hoạt động NLS thay thế.' : '- CHẾ ĐỘ GDHN KHÔNG TÍCH HỢP NLS: Khi có PPCT, các hoạt động dạy học chỉ được thiết kế xoay quanh nội dung Giáo dục hòa nhập (GDHN) đã trích xuất từ cột GDHN của đúng hàng PPCT. KHÔNG sinh hoạt hoạt động NLS.'}
    
    ĐỊNH DẠNG ĐẦU RA:
    - CHỈ trả về các section nội dung mới cần chèn. Không trả về toàn bộ giáo án.
    
    NỘI DUNG GIÁO ÁN GỐC:
    ${cleanLessonContent}
  `;

  const generationResult = await runWithGeminiResilience({
    selectedModel: options.selectedModel,
    provider,
    preferredKey,
    signal: options.signal,
    timeoutMs: 150_000,
    onModelStart: options.onModelStart,
    onFallback: options.onModelFallback,
    onNotice: options.onNotice,
    onKeyChanged: options.onKeyChanged,
    execute: async ({ ai, model, omitThinkingConfig, signal: attemptSignal }) => {
      const config = createGeminiConfig({
        model,
        provider,
        systemInstruction,
        maxOutputTokens: 32768,
        thinkingLevel: ThinkingLevel.MEDIUM,
        omitThinkingConfig,
        abortSignal: attemptSignal,
      });

      let rawText = '';
      if (typeof (ai.models as any).generateContentStream === 'function') {
        const stream = await (ai.models as any).generateContentStream({
          model,
          config,
          contents: userPrompt,
        });

        let notifiedStreaming = false;
        let lastProgressEmitAt = 0;
        let lastCompletedCount = -1;

        rawText = await consumeGeminiStream({
          stream,
          signal: attemptSignal,
          firstEventTimeoutMs: 35_000,
          firstTextTimeoutMs: 55_000,
          chunkIdleTimeoutMs: 30_000,
          totalTimeoutMs: 145_000,
          onTextDelta: (_delta, fullText) => {
            if (!notifiedStreaming) {
              notifiedStreaming = true;
              options.onStageChange?.('streaming');
            }
            const now = Date.now();
            const snapshot = extractStreamProgressSnapshot(fullText);
            if (
              snapshot.completedSections !== lastCompletedCount ||
              now - lastProgressEmitAt >= 250
            ) {
              lastProgressEmitAt = now;
              lastCompletedCount = snapshot.completedSections;
              options.onStreamProgress?.({
                model,
                ...snapshot,
              });
            }
          },
        });

        if (rawText) {
          options.onStreamProgress?.({
            model,
            ...extractStreamProgressSnapshot(rawText),
          });
        }
      } else {
        const response = await ai.models.generateContent({
          model,
          config,
          contents: userPrompt,
        });
        rawText = response.text || '';
      }

      if (!rawText || !rawText.trim()) {
        throw new Error("API trả về kết quả rỗng (Empty Response).");
      }

      return rawText;
    },
  });

  let generatedText = usesSeparateFullBilingualPass
    ? removeBilingualBlocks(generationResult.data)
    : generationResult.data;

  if (!/===(?:NLS|DC|AI|GDHN|NLNN|ATM|HCM|LCPCTN|BDKH|GDQPAN|LTCM|BI)_[^=]+===[\s\S]*?===END===/.test(generatedText)) {
    throw new Error('AI trả về sai cấu trúc XML Injection. Không có nội dung nào được ghi vào file gốc; vui lòng thử lại.');
  }

  if (usesSeparateFullBilingualPass) {
    const anchors = getTranslatableBilingualAnchors(options.docxAnchors || []);
    options.onStageChange?.('translation');
    options.onBilingualProgress?.(0, anchors.length);
    let translationModel = generationResult.model;

    const fullBilingualResult = await generateCompleteBilingualBlocks({
      anchors,
      onProgress: options.onBilingualProgress,
      translateBatch: async (batch) => {
        const batchResult = await runWithGeminiResilience({
          selectedModel: translationModel,
          provider,
          preferredKey,
          signal: options.signal,
          timeoutMs: 60_000,
          onModelStart: options.onModelStart,
          onFallback: options.onModelFallback,
          onNotice: options.onNotice,
          onKeyChanged: options.onKeyChanged,
          execute: async ({ ai, model, omitThinkingConfig, signal: attemptSignal }) => {
            const response = await ai.models.generateContent({
              model,
              config: createGeminiConfig({
                model,
                provider,
                systemInstruction: FULL_BILINGUAL_SYSTEM_INSTRUCTION,
                maxOutputTokens: 16384,
                thinkingLevel: ThinkingLevel.LOW,
                omitThinkingConfig,
                abortSignal: attemptSignal,
              }),
              contents: createFullBilingualBatchPrompt(info, batch),
            });

            if (!response.text) {
              throw new Error('API trả về lô bản dịch rỗng (Empty Bilingual Batch Response).');
            }

            return response.text;
          },
        });

        translationModel = batchResult.model;
        return batchResult.data;
      },
    });

    generatedText = `${generatedText}\n\n${fullBilingualResult.text}`;
  }

  return generatedText;
};
