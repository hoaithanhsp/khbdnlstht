export const Subject = {
  TOAN: "Toán",
  VAN: "Ngữ Văn",
  TIENG_VIET: "Tiếng Việt",
  KHTN: "Khoa học tự nhiên",
  LY: "Vật Lí",
  HOA: "Hóa Học",
  SINH: "Sinh Học",
  ANH: "Tiếng Anh",
  LS_DL: "Lịch sử và Địa lí",
  SU: "Lịch Sử",
  DIA: "Địa Lí",
  GDKTPL: "Giáo dục kinh tế và pháp luật",
  GDCD: "GDCD",
  DAO_DUC: "Đạo đức",
  TNXH: "Tự nhiên và Xã hội",
  KHOA_HOC: "Khoa học",
  CONG_NGHE: "Công Nghệ",
  TIN: "Tin Học",
  THE_DUC: "Thể Dục",
  NQTN: "Nghệ thuật",
  HDKH: "Hoạt động trải nghiệm",
  GDQPAN: "Giáo dục Quốc phòng - An ninh",
  GDDP: "Giáo dục Địa phương",
  OTHER: "Môn học khác",
} as const;

export type Subject = (typeof Subject)[keyof typeof Subject];

export interface LessonInfo {
  subject: Subject | string;
  grade: number | string;
  content: string;
  distributionContent?: string; // Nội dung phân phối chương trình
}

// Interface lưu trữ file DOCX gốc cho XML Injection
export interface OriginalDocxFile {
  arrayBuffer: ArrayBuffer;
  fileName: string;
  anchors: DocxTextAnchor[];
}

export interface DocxTextAnchor {
  id: string;
  paragraphIndex: number;
  text: string;
  inTable: boolean;
  hasMathOrOle: boolean;
}

export type BilingualMode = 'none' | 'partial' | 'full';

// Trình độ Khung NLNN (CEFR mapped for Vietnam)
export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2';

// Loại khuyết tật cho Giáo dục Hòa nhập
export type DisabilityType =
  | 'visual'       // Khuyết tật nhìn (Thị giác)
  | 'hearing'      // Khuyết tật nghe (Thính giác)
  | 'mobility'     // Khuyết tật vận động
  | 'intellectual' // Khuyết tật trí tuệ / Phát triển
  | 'speech'       // Khuyết tật ngôn ngữ / Giao tiếp
  | 'other';       // Khuyết tật khác

// 6 nội dung tích hợp bổ sung hoàn thiện bộ 9 nội dung tích hợp vào KHBD
export type AdditionalIntegratedContentId =
  | 'atm'     // 7. Giáo dục an toàn mạng toàn diện (CV 6206/BGDĐT-GDPT)
  | 'hcm'     // 8. Tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh (QĐ 2995/QĐ-BGDĐT)
  | 'lcpctn'  // 9. Liêm chính, PCTN, tiêu cực & tiết kiệm, chống lãng phí (QĐ 2907/QĐ-BGDĐT)
  | 'bdkh'    // 5. Biến đổi khí hậu – phòng, chống thiên tai (QĐ 553, CTrPH 01/2024, QĐ 2129)
  | 'gdqpan'  // 4. Giáo dục quốc phòng và an ninh (Luật GDQPAN & TT 08/2024)
  | 'ltcm';   // 6. Lý tưởng cách mạng, đạo đức, lối sống (QĐ 2546 THPT & QĐ 4736 THCS)

export type IntegrationLevelCode = 'A' | 'B' | 'B*' | 'NC' | 'C';

export type CompetenceSectionPrefix =
  | 'NLS'
  | 'DC'
  | 'AI'
  | 'BI'
  | 'GDHN'
  | 'NLNN'
  | 'ATM'
  | 'HCM'
  | 'LCPCTN'
  | 'BDKH'
  | 'GDQPAN'
  | 'LTCM';

export interface AdditionalIntegrationOptions {
  includeCyberSafety?: boolean;          // Giáo dục an toàn mạng toàn diện (CV 6206/BGDĐT-GDPT)
  cyberSafetyTopics?: string[];          // Các chủ đề chọn từ Khung 8 chủ đề CV 6206
  includeHoChiMinh?: boolean;            // Tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh (QĐ 2995/QĐ-BGDĐT)
  hoChiMinhStrands?: string[];           // Các mạch chọn từ Khung 5 mạch QĐ 2995
  includeIntegrity?: boolean;            // Liêm chính, PCTN, tiêu cực & tiết kiệm, chống lãng phí (QĐ 2907/QĐ-BGDĐT)
  integrityStrands?: string[];           // Các mạch chọn từ Khung 3 mạch QĐ 2907
  includeClimateChange?: boolean;        // Biến đổi khí hậu – phòng, chống thiên tai (QĐ 553, CTrPH 01/2024, QĐ 2129)
  climateChangeThemes?: string[];        // Địa chỉ/mạch gợi ý BĐKH – PCTT
  includeNationalDefense?: boolean;      // Giáo dục quốc phòng và an ninh (Luật GDQPAN & TT 08/2024)
  nationalDefenseThemes?: string[];      // Chủ đề lồng ghép GDQPAN
  includeRevolutionaryIdeals?: boolean;  // Giáo dục lý tưởng cách mạng, đạo đức, lối sống (QĐ 2546 / QĐ 4736)
  revolutionaryIdealsThemes?: string[];  // Mạch nội dung LTCM
  integrationAddressNote?: string;       // Ghi chú địa chỉ tích hợp cụ thể từ Kế hoạch môn học (tùy chọn)
}

export interface StreamProgressInfo {
  model: string;
  charsReceived: number;
  completedSections: number;
  currentSectionLabel?: string;
}

export interface ProcessingOptions extends AdditionalIntegrationOptions {
  analyzeOnly: boolean;
  detailedReport: boolean;
  comparisonExport: boolean;
  includeAICompetence?: boolean;  // Thêm năng lực trí tuệ nhân tạo vào giáo án
  includeInclusionCompetence?: boolean; // Thêm năng lực cho giáo án giáo dục hòa nhập (HSKT)
  includeDigitalCompetenceWithInclusion?: boolean; // Sinh thêm năng lực số khi tích hợp giáo dục hòa nhập
  inclusionDisabilityTypes?: DisabilityType[]; // Các loại khuyết tật được chọn
  inclusionOtherDescription?: string; // Mô tả khuyết tật khác (khi chọn 'other')
  includeForeignLanguage?: boolean; // Tích hợp năng lực ngoại ngữ
  foreignLanguageLevel?: CEFRLevel; // Trình độ ngoại ngữ CEFR
  includeMathKTD?: boolean; // Dành cho Toán KTD — tích hợp NLS vào cột phải bảng d) Tổ chức thực hiện
  bilingualMode?: BilingualMode;
  bilingualSection?: string;
  docxAnchors?: DocxTextAnchor[];
  apiKey?: string;
  provider?: 'gemini' | 'agent-platform';
  selectedModel?: string;
  signal?: AbortSignal;
  onStageChange?: (stage: 'connecting' | 'planning' | 'generation' | 'streaming' | 'translation') => void;
  onModelStart?: (info: { model: string; attemptIndex: number; totalModels: number; isProxy: boolean }) => void;
  onStreamProgress?: (info: StreamProgressInfo) => void;
  onBilingualProgress?: (completed: number, total: number) => void;
  onNotice?: (message: string | null) => void;
  onKeyChanged?: (newKey: string) => void;
  onModelFallback?: (event: {
    fromModel: string;
    toModel: string;
    reason: string;
    message: string;
  }) => void;
}

export interface GeminiResponse {
  rawText: string;
}
