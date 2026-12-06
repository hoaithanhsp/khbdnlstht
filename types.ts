

export enum Subject {
  TOAN = "Toán",
  VAN = "Ngữ Văn",
  LY = "Vật Lí",
  HOA = "Hóa Học",
  SINH = "Sinh Học",
  ANH = "Tiếng Anh",
  SU = "Lịch Sử",
  DIA = "Địa Lí",
  GDCD = "GDCD",
  CONG_NGHE = "Công Nghệ",
  TIN = "Tin Học",
  THE_DUC = "Thể Dục",
  NQTN = "Nghệ thuật",
  HDKH = "Hoạt động trải nghiệm",
  GDQPAN = "Giáo dục Quốc phòng - An ninh",
  GDDP = "Giáo dục Địa phương",
  OTHER = "Môn học khác"
}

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

export interface StreamProgressInfo {
  model: string;
  charsReceived: number;
  completedSections: number;
  currentSectionLabel?: string;
}

export interface ProcessingOptions {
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
