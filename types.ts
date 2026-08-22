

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

export interface ProcessingOptions {
  analyzeOnly: boolean;
  detailedReport: boolean;
  comparisonExport: boolean;
  includeAICompetence?: boolean;  // Thêm năng lực trí tuệ nhân tạo vào giáo án
  includeInclusionCompetence?: boolean; // Thêm năng lực cho giáo án giáo dục hòa nhập (HSKT)
  bilingualMode?: BilingualMode;
  bilingualSection?: string;
  docxAnchors?: DocxTextAnchor[];
  apiKey?: string;
  selectedModel?: string;
  onStageChange?: (stage: 'planning' | 'generation' | 'translation') => void;
  onBilingualProgress?: (completed: number, total: number) => void;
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
