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
  AlignmentType,
} from 'docx';
import FileSaver from 'file-saver';
import { BilingualMode, OriginalDocxFile } from '../types';
import { injectAdditionsIntoDocx } from '../services/docxXmlInjection';
import { getTranslatableBilingualAnchors } from '../services/bilingualBatching';
import {
  COLOR_TAG_HEX_MAP,
  convertMarkdownToWordXml,
  getCleanResultForPreview,
  parseAllNLSSections,
} from '../services/sectionParser';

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

const COLOR_LEGEND_ITEMS: Array<{ tag: string; label: string; cssColor: string }> = [
  { tag: '<red>', label: 'Năng lực số (màu đỏ)', cssColor: '#FF0000' },
  { tag: '<blue>', label: 'Năng lực AI (xanh lam)', cssColor: '#0066CC' },
  { tag: '<purple>', label: 'Giáo dục hòa nhập — KHGDCN (tím)', cssColor: '#7C3AED' },
  { tag: '<green>', label: 'Năng lực Ngoại ngữ CLIL (xanh lục)', cssColor: '#16A34A' },
  { tag: '<cyan>', label: 'An toàn mạng CV 6206 (xanh cổ vịt)', cssColor: '#0369A1' },
  { tag: '<amber>', label: 'Tư tưởng, phương pháp, phong cách HCM QĐ 2995 (vàng cam)', cssColor: '#B45309' },
  { tag: '<indigo>', label: 'Liêm chính, PCTN & tiết kiệm QĐ 2907 (chàm)', cssColor: '#4338CA' },
  { tag: '<teal>', label: 'BĐKH – PCTT (xanh ngọc)', cssColor: '#0F766E' },
  { tag: '<olive>', label: 'GD Quốc phòng & An ninh (xanh oliu)', cssColor: '#3F6212' },
  { tag: '<crimson>', label: 'Lý tưởng cách mạng, đạo đức, lối sống (đỏ hồng ngọc)', cssColor: '#BE123C' },
];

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

  // Helper: Parse text cho chế độ fallback tạo DOCX mới — hỗ trợ đủ 10 thẻ màu năng lực
  const parseTextWithFormatting = (text: string): TextRun[] => {
    const parts = text.split(
      /(\*\*.*?\*\*|\*.*?\*|<u>.*?<\/u>|<(?:red|blue|purple|green|cyan|amber|indigo|teal|olive|crimson)>.*?<\/(?:red|blue|purple|green|cyan|amber|indigo|teal|olive|crimson)>)/g
    );
    return parts.map((part) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return new TextRun({ text: part.slice(2, -2), bold: true });
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return new TextRun({ text: part.slice(1, -1), italics: true });
      }
      if (part.startsWith('<u>') && part.endsWith('</u>')) {
        return new TextRun({ text: part.replace(/<\/?u>/g, ''), underline: { type: UnderlineType.SINGLE } });
      }

      const colorMatch = part.match(
        /^<(red|blue|purple|green|cyan|amber|indigo|teal|olive|crimson)>([\s\S]*?)<\/\1>$/
      );
      if (colorMatch) {
        const tag = colorMatch[1];
        const inner = colorMatch[2];
        const hex = COLOR_TAG_HEX_MAP[tag] || '000000';
        return new TextRun({
          text: inner,
          color: hex,
          font: tag === 'red' && includeMathKTD ? 'Times New Roman' : undefined,
        });
      }

      return new TextRun({ text: part });
    });
  };

  // Helper: Tạo Table
  const createTableFromMarkdown = (tableLines: string[]): Table | null => {
    try {
      const validLines = tableLines.filter((line) => !line.match(/^\|?\s*[-:]+[-|\s:]*\|?\s*$/));
      const rows = validLines.map((line) => {
        const cells = line.split('|');
        if (line.trim().startsWith('|')) cells.shift();
        if (line.trim().endsWith('|')) cells.pop();
        return new TableRow({
          children: cells.map(
            (cellContent) =>
              new TableCell({
                children: [new Paragraph({ children: parseTextWithFormatting(cellContent.trim()) })],
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 1, color: '000000' },
                  bottom: { style: BorderStyle.SINGLE, size: 1, color: '000000' },
                  left: { style: BorderStyle.SINGLE, size: 1, color: '000000' },
                  right: { style: BorderStyle.SINGLE, size: 1, color: '000000' },
                },
                width: { size: 100 / cells.length, type: WidthType.PERCENTAGE },
              })
          ),
        });
      });
      return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
    } catch {
      return null;
    }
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
          section.prefix === 'BI' ? 'bilingual' : 'addition',
          includeMathKTD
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
    const ktdSections = sections.filter((s) => s.findNextTableCell);
    if (ktdSections.length > 0) {
      console.log(`KTD: ${ktdSections.length} section(s) dùng findNextTableCell:`, ktdSections.map((s) => s.marker));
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
            children.push(new Paragraph({ text: '' }));
          }
          tableBuffer = [];
        }
        inTable = false;
      }

      if (!trimmed || (trimmed.startsWith('===') && trimmed.endsWith('==='))) continue;

      if (trimmed.startsWith('## ')) {
        children.push(
          new Paragraph({
            children: parseTextWithFormatting(trimmed.replace('## ', '')),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 200, after: 100 },
          })
        );
      } else if (trimmed.startsWith('### ')) {
        children.push(
          new Paragraph({
            children: parseTextWithFormatting(trimmed.replace('### ', '')),
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 150, after: 50 },
          })
        );
      } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        children.push(
          new Paragraph({
            children: parseTextWithFormatting(trimmed.substring(2)),
            bullet: { level: 0 },
          })
        );
      } else {
        children.push(
          new Paragraph({
            children: parseTextWithFormatting(trimmed),
            spacing: { after: 100 },
            alignment: AlignmentType.JUSTIFIED,
          })
        );
      }
    }

    if (tableBuffer.length > 0) {
      const tableNode = createTableFromMarkdown(tableBuffer);
      if (tableNode) children.push(tableNode);
    }

    const doc = new Document({
      sections: [{ properties: {}, children }],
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
        const missingAnchors = expectedAnchors.filter((anchor) => !translatedAnchorIds.has(anchor.id));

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
        const suffix =
          bilingualMode === 'full'
            ? '_NLS_Song_ngu_toan_bo.docx'
            : bilingualMode === 'partial'
              ? '_NLS_Song_ngu_mot_phan.docx'
              : '_NLS.docx';
        fileName = originalDocx.fileName.replace(/\.docx$/i, suffix);
      } else {
        console.log('Tạo file DOCX mới...');
        blob = await createNewDocx(result);
        const baseName = originalDocx?.fileName.replace(/\.docx$/i, '') || 'Giao_an_NLS';
        const suffix =
          bilingualMode === 'full'
            ? '_NLS_Song_ngu_toan_bo.docx'
            : bilingualMode === 'partial'
              ? '_NLS_Song_ngu_mot_phan.docx'
              : '.docx';
        fileName = `${baseName}${suffix}`;
      }

      FileSaver.saveAs(blob, fileName);
    } catch (error) {
      console.error('Lỗi tạo file docx:', error);
      const errorMessage = error instanceof Error ? error.message : '';
      if (errorMessage.startsWith('Bản song ngữ chưa đủ')) {
        alert(errorMessage);
      } else {
        alert('Không thể tạo file .docx. Hệ thống sẽ tải về file văn bản thô.');
        handleDownloadTxt();
      }
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!result) return;
    const blob = new Blob([result], { type: 'text/plain' });
    const suffix =
      bilingualMode === 'full'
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
            <circle cx="48" cy="48" r="40" stroke="#e2e8f0" strokeWidth="8" fill="none" />
            <circle
              cx="48"
              cy="48"
              r="40"
              stroke="#3b82f6"
              strokeWidth="8"
              fill="none"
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
        <h3 className="text-lg font-semibold text-blue-900 text-center">{progressText || 'Đang xử lý...'}</h3>
        {progressDetail && <p className="text-slate-600 mt-1.5 text-sm text-center max-w-lg">{progressDetail}</p>}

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
    red: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#FF0000' }}>{children}</span>,
    blue: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#0066CC' }}>{children}</span>,
    purple: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#7C3AED' }}>{children}</span>,
    green: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#16A34A' }}>{children}</span>,
    cyan: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#0369A1' }}>{children}</span>,
    amber: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#B45309' }}>{children}</span>,
    indigo: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#4338CA' }}>{children}</span>,
    teal: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#0F766E' }}>{children}</span>,
    olive: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#3F6212' }}>{children}</span>,
    crimson: ({ children }: { children: React.ReactNode }) => <span style={{ color: '#BE123C' }}>{children}</span>,
  };

  const sections = parseAllNLSSections(result);
  const bilingualSectionCount = sections.filter((section) => section.prefix === 'BI').length;
  const fullBilingualExpectedCount = originalDocx
    ? getTranslatableBilingualAnchors(originalDocx.anchors).length
    : bilingualSectionCount;

  const activeColorItems = COLOR_LEGEND_ITEMS.filter((item) => result.includes(item.tag));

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
              <>
                Đã tạo <strong>{sections.length} phần</strong> nội dung tích hợp để chèn vào giáo án.
              </>
            ) : bilingualMode === 'full' ? (
              <>
                Đã tạo bản dịch cho{' '}
                <strong>
                  {bilingualSectionCount}/{fullBilingualExpectedCount} đoạn có nội dung
                </strong>
                , bao gồm toàn bộ phần Tiến trình dạy học.
              </>
            ) : (
              <>
                Đã tạo <strong>{bilingualSectionCount} đoạn</strong> tiếng Anh để chèn vào phần được chọn trong giáo án
                gốc.
              </>
            )}
            {result.includes('(Nội dung trích xuất nguyên văn từ PPCT)') && (
              <span className="block text-green-700 font-medium mt-1 text-sm bg-green-100 p-2 rounded">
                ✓ Đã áp dụng CHÍNH XÁC nội dung năng lực từ PPCT.
              </span>
            )}
          </p>
          {originalDocx && (
            <p className="text-green-600 font-medium mt-2 text-sm bg-green-50 p-2 rounded">
              ✓ XML Injection: giữ nguyên <strong>bảng biểu, MathType/OLE, hình ảnh và cấu trúc</strong>; chỉ chèn nội
              dung mới đúng vị trí Mục tiêu / Phẩm chất / Thiết bị / Hoạt động
            </p>
          )}
          {activeColorItems.length > 0 && (
            <div className="mt-2 bg-white/90 border border-blue-100 px-3.5 py-2.5 rounded-lg max-w-2xl mx-auto">
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-medium">
                {activeColorItems.map((item) => (
                  <span key={item.tag} className="inline-flex items-center gap-1.5" style={{ color: item.cssColor }}>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.cssColor }}
                    />
                    <span>
                      {item.tag === '<red>' && includeMathKTD
                        ? 'Năng lực số (màu đỏ • Times New Roman — Toán KTD)'
                        : item.label}
                    </span>
                  </span>
                ))}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Phân bố vào:{' '}
                {includeMathKTD
                  ? 'Mục tiêu + Cột phải bảng d) Tổ chức thực hiện'
                  : 'Mục I (Năng lực / Phẩm chất) + Mục II (Học liệu) + Mục III (Các Hoạt động)'}
              </p>
            </div>
          )}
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
            <>
              Thu gọn xem trước <ChevronUp size={16} className="ml-1" />
            </>
          ) : (
            <>
              Xem trước nội dung{bilingualMode === 'none' ? ` (${sections.length} phần)` : ' song ngữ'}{' '}
              <ChevronDown size={16} className="ml-1" />
            </>
          )}
        </button>
      </div>

      {showPreview && (
        <div className="p-8 prose prose-blue max-w-none prose-p:text-slate-700 prose-headings:text-blue-900 border-t border-slate-100 bg-slate-50/50">
          <ReactMarkdown rehypePlugins={[rehypeRaw]} components={components as any}>
            {getCleanResultForPreview(result)}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
};

export default ResultDisplay;
