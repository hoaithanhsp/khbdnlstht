import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import LessonForm from './components/LessonForm';
import ContentInput from './components/ContentInput';
import ResultDisplay from './components/ResultDisplay';
import { Subject, OriginalDocxFile } from './types';
import { generateNLSLessonPlan } from './services/geminiService';
import { Sparkles, Settings2, Key } from 'lucide-react';
import ApiKeyModal from './components/ApiKeyModal';
import {
  DEFAULT_GEMINI_MODEL,
  isSupportedGeminiModel,
  isValidGoogleAiApiKey,
} from './services/googleAiApi';

const App: React.FC = () => {
  // State for Form
  const [subject, setSubject] = useState<Subject>(Subject.TOAN);
  const [grade, setGrade] = useState<number>(7);

  // Content States
  const [lessonContent, setLessonContent] = useState<string>('');
  const [distributionContent, setDistributionContent] = useState<string>('');

  // State for Options
  const [includeAICompetence, setIncludeAICompetence] = useState(false);

  // App State
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // API Key State
  const [apiKey, setApiKey] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_GEMINI_MODEL);
  const [showApiKeyModal, setShowApiKeyModal] = useState<boolean>(false);

  // State lưu trữ file DOCX gốc cho XML Injection
  const [originalDocx, setOriginalDocx] = useState<OriginalDocxFile | null>(null);

  useEffect(() => {
    const storedKey = localStorage.getItem('GEMINI_API_KEY');
    const storedModel = localStorage.getItem('GEMINI_MODEL_ID');

    if (storedModel && isSupportedGeminiModel(storedModel)) {
      setSelectedModel(storedModel);
    }

    if (storedKey) {
      setApiKey(storedKey);
    } else {
      setShowApiKeyModal(true);
    }
  }, []);

  const handleSaveApiKey = (key: string, model = DEFAULT_GEMINI_MODEL) => {
    const modelToSave = isSupportedGeminiModel(model) ? model : DEFAULT_GEMINI_MODEL;

    localStorage.setItem('GEMINI_API_KEY', key);
    localStorage.setItem('GEMINI_MODEL_ID', modelToSave);
    setApiKey(key);
    setSelectedModel(modelToSave);
    setShowApiKeyModal(false);
  };

  // Progress state for simulated progress bar
  const [progress, setProgress] = useState<number>(0);
  const [progressText, setProgressText] = useState<string>('');

  const handleProcess = async () => {
    if (!lessonContent || lessonContent.trim().length === 0) {
      setError("Vui lòng tải lên file giáo án (Giáo án trống hoặc chưa được tải).");
      return;
    }

    if (!isValidGoogleAiApiKey(apiKey)) {
      setError("Vui long nhap Gemini API Key hop le (bat dau bang AIzaSy hoac AQ).");
      setShowApiKeyModal(true);
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    setProgress(0);
    setProgressText('Đang chuẩn bị...');

    // Simulated progress timer - increases progress over time to show activity
    const progressSteps = [
      { percent: 10, text: 'Đang phân tích cấu trúc giáo án...', delay: 1000 },
      { percent: 25, text: 'Đang xác định các hoạt động dạy học...', delay: 3000 },
      { percent: 40, text: 'Đang tích hợp năng lực số...', delay: 6000 },
      { percent: 55, text: 'Đang lựa chọn vị trí chèn NLS...', delay: 10000 },
      { percent: 70, text: 'Đang tạo nội dung NLS chi tiết...', delay: 15000 },
      { percent: 85, text: 'Đang hoàn thiện giáo án...', delay: 25000 },
      { percent: 95, text: 'Sắp hoàn thành...', delay: 40000 },
    ];

    const timers: NodeJS.Timeout[] = [];
    progressSteps.forEach(step => {
      const timer = setTimeout(() => {
        setProgress(step.percent);
        setProgressText(step.text);
      }, step.delay);
      timers.push(timer);
    });

    try {
      // Pass both contents to service
      const generatedText = await generateNLSLessonPlan(
        {
          subject,
          grade,
          content: lessonContent,
          distributionContent: distributionContent
        },
        { analyzeOnly: false, detailedReport: false, comparisonExport: false, includeAICompetence, apiKey, selectedModel }
      );

      if (!generatedText || generatedText.trim().length === 0) {
        throw new Error("AI trả về kết quả rỗng. Vui lòng thử lại với file giáo án rõ ràng hơn.");
      }

      setProgress(100);
      setProgressText('Hoàn thành!');
      setResult(generatedText);
    } catch (err: any) {
      console.error("Process Error:", err);
      setError(err.message || "Đã xảy ra lỗi không xác định khi kết nối với AI.");
    } finally {
      // Clear all timers
      timers.forEach(timer => clearTimeout(timer));
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#E3F2FD] font-sans pb-12">
      <Header onOpenSettings={() => setShowApiKeyModal(true)} />

      <main className="max-w-5xl mx-auto px-4 mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left Column: Inputs */}
          <div className="lg:col-span-2 space-y-6">
            <LessonForm
              subject={subject} setSubject={setSubject}
              grade={grade} setGrade={setGrade}
            />

            <ContentInput
              lessonContent={lessonContent}
              setLessonContent={setLessonContent}
              distributionContent={distributionContent}
              setDistributionContent={setDistributionContent}
              onOriginalDocxLoaded={setOriginalDocx}
            />

            {/* Options Panel */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-sky-200">
              <div className="flex items-center mb-4">
                <Settings2 className="text-sky-600 mr-2" size={20} />
                <h3 className="font-semibold text-sky-900">Tùy chọn nâng cao</h3>
              </div>
              <div className="flex flex-col space-y-2">
                <label className="flex items-center space-x-3 cursor-pointer p-3 bg-sky-50 rounded-lg hover:bg-sky-100 transition-colors border border-sky-200">
                  <input
                    type="checkbox"
                    checked={includeAICompetence}
                    onChange={(e) => setIncludeAICompetence(e.target.checked)}
                    className="w-5 h-5 text-sky-600 rounded border-sky-400 focus:ring-sky-500"
                  />
                  <div>
                    <span className="text-sm font-medium text-sky-800">Thêm năng lực trí tuệ nhân tạo vào giáo án</span>
                    <p className="text-xs text-sky-600 mt-0.5">AI sẽ phân tích và gắn năng lực AI phù hợp vào các hoạt động dạy học (hiển thị màu xanh lam)</p>
                  </div>
                </label>
              </div>
            </div>

            {/* API Key Config Button */}
            <div className="flex justify-end items-center space-x-3">
              {!apiKey && (
                <span className="text-sm text-orange-600 font-medium animate-pulse">
                  ⚠️ Vui lòng lấy API KEY trước khi sử dụng app
                </span>
              )}
              <button
                onClick={() => setShowApiKeyModal(true)}
                className="text-sm text-blue-600 hover:text-blue-800 flex items-center space-x-1"
              >
                <Key size={16} />
                <span>Cấu hình API Key</span>
              </button>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center">
                <span className="font-medium mr-2">Lỗi:</span> {error}
              </div>
            )}

            <button
              onClick={handleProcess}
              disabled={loading}
              className={`w-full py-4 rounded-xl shadow-lg flex items-center justify-center space-x-2 text-white font-bold text-lg transition-all transform hover:-translate-y-1 ${loading
                ? 'bg-slate-400 cursor-not-allowed'
                : 'bg-gradient-to-r from-blue-600 to-blue-800 hover:shadow-blue-500/30'
                }`}
            >
              {loading ? (
                <span>Đang xử lý...</span>
              ) : (
                <>
                  <Sparkles size={24} />
                  <span>BẮT ĐẦU SOẠN GIÁO ÁN</span>
                </>
              )}
            </button>
          </div>

          {/* Right Column: Info */}
          <div className="hidden lg:block space-y-6">
            <div className="bg-blue-800 text-white p-6 rounded-xl shadow-md">
              <h3 className="font-bold text-lg mb-4">Hướng dẫn nhanh</h3>
              <ul className="space-y-3 text-blue-100 text-sm">
                <li className="flex items-start">
                  <span className="bg-blue-600 rounded-full w-5 h-5 flex items-center justify-center text-xs mr-2 mt-0.5">1</span>
                  Chọn môn học và khối lớp.
                </li>
                <li className="flex items-start">
                  <span className="bg-blue-600 rounded-full w-5 h-5 flex items-center justify-center text-xs mr-2 mt-0.5">2</span>
                  <b>Bắt buộc:</b> Tải lên file giáo án (.docx hoặc .pdf).
                </li>
                <li className="flex items-start">
                  <span className="bg-blue-500/50 rounded-full w-5 h-5 flex items-center justify-center text-xs mr-2 mt-0.5">3</span>
                  <i>Tùy chọn:</i> Tải file PPCT nếu muốn AI tham khảo năng lực cụ thể của trường.
                </li>
              </ul>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-blue-100">
              <h3 className="font-bold text-blue-900 mb-2">Miền năng lực số</h3>
              <div className="space-y-2">
                {[
                  "Khai thác dữ liệu và thông tin",
                  "Giao tiếp và Hợp tác",
                  "Sáng tạo nội dung số",
                  "An toàn số",
                  "Giải quyết vấn đề",
                  "Ứng dụng AI"
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center text-sm text-slate-600">
                    <div className="w-1.5 h-1.5 bg-blue-400 rounded-full mr-2"></div>
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Result Section */}
        <div className="mt-8">
          <ResultDisplay result={result} loading={loading} originalDocx={originalDocx} progress={progress} progressText={progressText} />
        </div>
      </main>

      {/* Footer Promotion */}
      <footer className="bg-slate-800 text-slate-300 py-8 px-4 mt-auto border-t border-slate-700 no-print">
        <div className="max-w-5xl mx-auto text-center">
          <div className="mb-6 p-6 bg-gradient-to-r from-blue-900/40 to-indigo-900/40 rounded-2xl border border-blue-500/20 backdrop-blur-sm">
            <p className="font-bold text-lg md:text-xl text-blue-200 mb-3 leading-relaxed">
              ĐĂNG KÝ KHOÁ HỌC THỰC CHIẾN VIẾT SKKN, TẠO APP DẠY HỌC, TẠO MÔ PHỎNG TRỰC QUAN <br className="hidden md:block" />
              <span className="text-yellow-400">CHỈ VỚI 1 CÂU LỆNH</span>
            </p>
            <a
              href="https://forms.gle/d7AmcT9MTyGy7bJd8"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-full transition-all transform hover:-translate-y-1 shadow-lg shadow-blue-900/50"
            >
              ĐĂNG KÝ NGAY
            </a>
          </div>

          <div className="space-y-2 text-sm md:text-base">
            <p className="font-medium text-slate-400">Mọi thông tin vui lòng liên hệ:</p>
            <div className="flex flex-col md:flex-row items-center justify-center gap-2 md:gap-6">
              <a
                href="https://www.facebook.com/tranhoaithanhvicko/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-blue-400 transition-colors duration-200 flex items-center gap-2"
              >
                <span className="font-bold">Facebook:</span> tranhoaithanhvicko
              </a>
              <div className="hidden md:block w-1.5 h-1.5 rounded-full bg-slate-600"></div>
              <span className="hover:text-emerald-400 transition-colors duration-200 cursor-default flex items-center gap-2">
                <span className="font-bold">Zalo:</span> 0348296773
              </span>
            </div>
          </div>
        </div>
      </footer>

      <ApiKeyModal
        isOpen={showApiKeyModal}
        onSave={handleSaveApiKey}
        onClose={() => setShowApiKeyModal(false)}
        initialKey={apiKey}
        initialModel={selectedModel}
      />
    </div>
  );
};

export default App;
