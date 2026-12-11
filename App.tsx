import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import LessonForm from './components/LessonForm';
import ContentInput from './components/ContentInput';
import ResultDisplay from './components/ResultDisplay';
import { Subject, OriginalDocxFile, BilingualMode, CEFRLevel, DisabilityType, AdditionalIntegrationOptions } from './types';
import { generateNLSLessonPlan } from './services/geminiService';
import { Sparkles, Settings2, Key, Languages, ExternalLink, HeartHandshake, Globe, Calculator, Download, Play, Gamepad2, Film, Eye, Gift, FileText, Bot } from 'lucide-react';
import ApiKeyModal from './components/ApiKeyModal';
import SkknAppsPromo from './components/SkknAppsPromo';
import AdditionalIntegrationsPanel from './components/AdditionalIntegrationsPanel';
import { getNLSProficiencyByGrade } from './services/integratedContents';
import {
  AGENT_PLATFORM_MODEL_OPTIONS,
  AiProvider,
  DEFAULT_AGENT_PLATFORM_MODEL,
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_OPTIONS,
  GEMINI_MODEL_STORAGE_KEY,
  LEGACY_GEMINI_MODEL_STORAGE_KEYS,
  apiKeyManager,
  checkServerProxyAvailable,
  getServerProxyStatus,
  isValidGoogleAiApiKey,
} from './services/googleAiApi';

const App: React.FC = () => {
  // State for Form
  const [subject, setSubject] = useState<Subject | string>(Subject.TOAN);
  const [grade, setGrade] = useState<number | string>(7);

  // Content States
  const [lessonContent, setLessonContent] = useState<string>('');
  const [distributionContent, setDistributionContent] = useState<string>('');

  // State for Options
  const [includeAICompetence, setIncludeAICompetence] = useState(false);
  const [includeInclusionCompetence, setIncludeInclusionCompetence] = useState(false);
  const [includeDigitalCompetenceWithInclusion, setIncludeDigitalCompetenceWithInclusion] = useState(false);
  const [inclusionDisabilityTypes, setInclusionDisabilityTypes] = useState<DisabilityType[]>([]);
  const [inclusionOtherDescription, setInclusionOtherDescription] = useState('');
  const [includeForeignLanguage, setIncludeForeignLanguage] = useState(false);
  const [foreignLanguageLevel, setForeignLanguageLevel] = useState<CEFRLevel>('A1');
  const [bilingualMode, setBilingualMode] = useState<BilingualMode>('none');
  const [bilingualSection, setBilingualSection] = useState('');
  const [includeMathKTD, setIncludeMathKTD] = useState(false);
  const [additionalIntegrations, setAdditionalIntegrations] = useState<AdditionalIntegrationOptions>({});

  // App State
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  // API Key & Multi-Key Rotation State (api.md v5.0)
  const [provider, setProvider] = useState<AiProvider>(() => apiKeyManager.getProvider());
  const [apiKey, setApiKey] = useState<string>('');
  const [keyPoolCount, setKeyPoolCount] = useState<number>(() => apiKeyManager.getKeyStats().total);
  const [serverProxyAvailable, setServerProxyAvailable] = useState<boolean>(() => getServerProxyStatus().available);
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_GEMINI_MODEL);
  const [showApiKeyModal, setShowApiKeyModal] = useState<boolean>(false);

  // State lưu trữ file DOCX gốc cho XML Injection
  const [originalDocx, setOriginalDocx] = useState<OriginalDocxFile | null>(null);

  const syncKeyState = (nextProvider?: AiProvider) => {
    const activeProv = nextProvider || apiKeyManager.getProvider();
    setProvider(activeProv);
    setKeyPoolCount(apiKeyManager.getKeyStats().total);
    const activeKey =
      activeProv === 'agent-platform'
        ? apiKeyManager.getAgentPlatformKey()
        : apiKeyManager.getActiveKey() || '';
    setApiKey(activeKey);
    return { activeProv, activeKey };
  };

  useEffect(() => {
    LEGACY_GEMINI_MODEL_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));

    const { activeProv, activeKey } = syncKeyState();
    const storedModel = localStorage.getItem(GEMINI_MODEL_STORAGE_KEY);
    const validOptions =
      activeProv === 'agent-platform' ? AGENT_PLATFORM_MODEL_OPTIONS : GEMINI_MODEL_OPTIONS;
    const defaultModel =
      activeProv === 'agent-platform' ? DEFAULT_AGENT_PLATFORM_MODEL : DEFAULT_GEMINI_MODEL;

    if (storedModel && validOptions.some((m) => m.id === storedModel)) {
      setSelectedModel(storedModel);
    } else {
      localStorage.setItem(GEMINI_MODEL_STORAGE_KEY, defaultModel);
      setSelectedModel(defaultModel);
    }

    const stats = apiKeyManager.getKeyStats();
    const hasUserKey =
      activeProv === 'agent-platform'
        ? isValidGoogleAiApiKey(activeKey)
        : stats.total - stats.error > 0;

    let cancelled = false;
    checkServerProxyAvailable().then((proxyStatus) => {
      if (cancelled) return;
      setServerProxyAvailable(proxyStatus.available);
      if (!hasUserKey && !(activeProv === 'gemini' && proxyStatus.available)) {
        setShowApiKeyModal(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveApiKey = (
    key: string,
    model = DEFAULT_GEMINI_MODEL,
    nextProvider?: AiProvider
  ) => {
    const activeProv = nextProvider || apiKeyManager.getProvider();
    apiKeyManager.setProvider(activeProv);

    const validOptions =
      activeProv === 'agent-platform' ? AGENT_PLATFORM_MODEL_OPTIONS : GEMINI_MODEL_OPTIONS;
    const defaultModel =
      activeProv === 'agent-platform' ? DEFAULT_AGENT_PLATFORM_MODEL : DEFAULT_GEMINI_MODEL;
    const modelToSave = validOptions.some((m) => m.id === model) ? model : defaultModel;

    localStorage.setItem(GEMINI_MODEL_STORAGE_KEY, modelToSave);
    LEGACY_GEMINI_MODEL_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));

    const { activeKey } = syncKeyState(activeProv);
    if (!activeKey && key) {
      setApiKey(key);
    }
    setSelectedModel(modelToSave);
    setShowApiKeyModal(false);
  };

  // Progress state driven by real streaming/model events (không khóa giả ở 95%)
  const [progress, setProgress] = useState<number>(0);
  const [progressText, setProgressText] = useState<string>('');
  const [progressDetail, setProgressDetail] = useState<string>('');
  const [activeRunningModel, setActiveRunningModel] = useState<string>('');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);
  const hasStreamingStartedRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleCancelProcess = () => {
    abortControllerRef.current?.abort();
  };

  const handleProcess = async () => {
    if (!subject || (typeof subject === 'string' && subject.trim() === 'Môn học khác')) {
      setError("Vui lòng nhập tên môn học cụ thể trong mục Môn học khác.");
      return;
    }

    if (!grade || (typeof grade === 'string' && grade.trim() === 'Mầm non')) {
      setError("Vui lòng nhập lớp hoặc độ tuổi cụ thể cho khối Mầm non.");
      return;
    }

    if (!lessonContent || lessonContent.trim().length === 0) {
      setError("Vui lòng tải lên file giáo án (Giáo án trống hoặc chưa được tải).");
      return;
    }

    if (bilingualMode !== 'none' && !originalDocx) {
      setError("Để tạo song ngữ mà vẫn giữ nguyên bảng biểu, MathType và cấu trúc cũ, vui lòng tải giáo án định dạng DOCX.");
      return;
    }

    const activeProvider = apiKeyManager.getProvider();
    const stats = apiKeyManager.getKeyStats();
    const canUseServerProxy =
      activeProvider === 'gemini' && (serverProxyAvailable || getServerProxyStatus().available);
    const hasConfiguredKey =
      activeProvider === 'agent-platform'
        ? isValidGoogleAiApiKey(apiKeyManager.getAgentPlatformKey() || apiKey)
        : stats.total - stats.error > 0 || isValidGoogleAiApiKey(apiKey) || canUseServerProxy;

    if (!hasConfiguredKey) {
      setError(
        activeProvider === 'agent-platform'
          ? "Vui lòng nhập Agent Platform API Key hợp lệ (bắt đầu bằng AQ hoặc AIza)."
          : "Vui lòng nhập ít nhất 1 Gemini API Key hợp lệ (bắt đầu bằng AIzaSy hoặc AQ) để hệ thống tự động xoay vòng."
      );
      setShowApiKeyModal(true);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    hasStreamingStartedRef.current = false;

    setLoading(true);
    setError(null);
    setFallbackNotice(null);
    setResult(null);
    setProgress(8);
    setElapsedSeconds(0);
    setActiveRunningModel(selectedModel);
    setProgressText('Đang kết nối AI và phân tích cấu trúc giáo án...');
    setProgressDetail('Đang gửi yêu cầu 1 lượt streaming để rút ngắn tối đa thời gian chờ...');

    setTimeout(() => {
      resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);

    const startedAt = Date.now();
    const ticker = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(elapsed);

      // Trong pha AI suy luận (chưa xuất chunk đầu tiên), chỉ nhích mượt tối đa tới 54% — KHÔNG nhảy giả lên 95%
      if (!hasStreamingStartedRef.current) {
        const thinkingPercent = Math.min(54, Math.round(10 + 44 * (1 - Math.exp(-elapsed / 18))));
        setProgress((current) => Math.max(current, thinkingPercent));
        if (elapsed >= 25) {
          setProgressText('AI đang hoàn tất bước suy luận sâu...');
          setProgressDetail('Nếu model phản hồi quá chậm, hệ thống sẽ tự động chuyển sang model nhanh hơn.');
        } else if (elapsed >= 12) {
          setProgressText('AI đang xác định hoạt động & phương án tích hợp năng lực...');
        } else if (elapsed >= 4) {
          setProgressText('AI đang phân tích giáo án và đối chiếu yêu cầu...');
        }
      }
    }, 1000);

    try {
      // Pass both contents to service
      const generatedText = await generateNLSLessonPlan(
        {
          subject,
          grade,
          content: lessonContent,
          distributionContent: distributionContent
        },
        {
          analyzeOnly: false,
          detailedReport: false,
          comparisonExport: false,
          includeAICompetence,
          includeMathKTD,
          includeInclusionCompetence,
          includeDigitalCompetenceWithInclusion: includeInclusionCompetence ? includeDigitalCompetenceWithInclusion : undefined,
          inclusionDisabilityTypes: includeInclusionCompetence ? inclusionDisabilityTypes : undefined,
          inclusionOtherDescription: includeInclusionCompetence && inclusionDisabilityTypes.includes('other') ? inclusionOtherDescription : undefined,
          includeForeignLanguage,
          foreignLanguageLevel: includeForeignLanguage ? foreignLanguageLevel : undefined,
          ...additionalIntegrations,
          bilingualMode,
          bilingualSection: bilingualSection.trim(),
          docxAnchors: originalDocx?.anchors,
          apiKey:
            activeProvider === 'agent-platform'
              ? apiKeyManager.getAgentPlatformKey() || apiKey
              : apiKeyManager.getActiveKey() || apiKey,
          provider: activeProvider,
          selectedModel,
          signal: controller.signal,
          onModelStart: ({ model, attemptIndex, isProxy }) => {
            setActiveRunningModel(isProxy ? `${model} (Server Proxy)` : model);
            if (attemptIndex > 1) {
              hasStreamingStartedRef.current = false;
              setProgressText(`Đang xử lý lại bằng model dự phòng ${model}...`);
              setProgressDetail('Hệ thống tự động chuyển đổi để tránh chậm hoặc quá tải.');
            }
          },
          onStageChange: (stage) => {
            if (stage === 'planning' || stage === 'connecting') {
              setProgress((current) => Math.max(current, 10));
              setProgressText('Đang phân tích cấu trúc giáo án...');
            } else if (stage === 'generation') {
              setProgress((current) => Math.max(current, 15));
              setProgressText('AI đang phân tích giáo án và lên phương án tích hợp...');
            } else if (stage === 'streaming') {
              hasStreamingStartedRef.current = true;
              setProgress((current) => Math.max(current, 58));
              setProgressText('AI đang viết các phần nội dung tích hợp...');
              setProgressDetail('Đã bắt đầu nhận dữ liệu trực tiếp từ AI...');
            } else {
              hasStreamingStartedRef.current = true;
              setProgress((current) => Math.max(current, 72));
              setProgressText('Đang dịch toàn bộ giáo án theo từng phần...');
            }
          },
          onStreamProgress: ({ model, charsReceived, completedSections, currentSectionLabel }) => {
            hasStreamingStartedRef.current = true;
            setActiveRunningModel(model);
            const bySections = completedSections * 6;
            const byChars = Math.min(28, Math.round((charsReceived / 3500) * 28));
            const realPercent = Math.min(96, 58 + Math.max(bySections, byChars));
            setProgress((current) => Math.max(current, realPercent));
            setProgressText(
              currentSectionLabel
                ? `Đang soạn: ${currentSectionLabel}`
                : 'AI đang viết nội dung tích hợp...'
            );
            setProgressDetail(
              `Đã hoàn thành ${completedSections} phần • ${charsReceived.toLocaleString('vi-VN')} ký tự`
            );
          },
          onBilingualProgress: (completed, total) => {
            hasStreamingStartedRef.current = true;
            const percent = total > 0 ? 72 + Math.round((completed / total) * 26) : 72;
            setProgress((current) => Math.max(current, percent));
            setProgressText(`Đang tạo song ngữ toàn bộ: ${completed}/${total} đoạn...`);
            setProgressDetail(`Tiến độ dịch thuật: ${completed}/${total} đoạn XML`);
          },
          onNotice: (noticeMessage) => {
            setFallbackNotice(noticeMessage);
          },
          onKeyChanged: (nextKey) => {
            setApiKey(nextKey);
            setKeyPoolCount(apiKeyManager.getKeyStats().total);
          },
          onModelFallback: ({ fromModel, toModel, message }) => {
            setFallbackNotice(`Model ${fromModel} đang bận (${message}); hệ thống đang tự động chuyển sang ${toModel} để tiếp tục xử lý mượt mà.`);
          },
        }
      );

      if (!generatedText || generatedText.trim().length === 0) {
        throw new Error("AI trả về kết quả rỗng. Vui lòng thử lại với file giáo án rõ ràng hơn.");
      }

      setFallbackNotice(null);
      setProgress(100);
      setProgressText('Hoàn thành!');
      setProgressDetail('Đã sẵn sàng xem trước và tải về file .docx');
      setResult(generatedText);
    } catch (err: any) {
      if (controller.signal.aborted) {
        setFallbackNotice(null);
        setError('Đã dừng quá trình soạn giáo án theo yêu cầu.');
      } else {
        console.error("Process Error:", err);
        setError(err.message || "Đã xảy ra lỗi không xác định khi kết nối với AI.");
      }
    } finally {
      clearInterval(ticker);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#E3F2FD] font-sans pb-12">
      <Header onOpenSettings={() => setShowApiKeyModal(true)} />

      <main className="max-w-5xl mx-auto px-4 mt-8">
        {/* Thông báo nổi bật: Cổng WebGame Giáo Dục 3D */}
        <div className="mb-6 no-print">
          <a
            href="https://fullgame3dvip.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="block group relative cursor-pointer overflow-hidden rounded-2xl bg-gradient-to-br from-teal-400 via-teal-600 to-cyan-600 p-[1.5px] shadow-xl shadow-teal-700/15 transition-all duration-300 hover:shadow-2xl hover:-translate-y-0.5"
          >
            <div className="relative overflow-hidden rounded-[14.5px] bg-gradient-to-br from-[#0D9488] via-[#10A39B] to-[#0891B2] px-6 py-5 md:px-7 md:py-6 text-white">
              {/* Hiệu ứng ánh sáng xanh ngọc tươi sáng */}
              <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-teal-200/25 blur-3xl" />

              <div className="relative flex flex-col gap-2.5">
                <h2 className="text-lg sm:text-xl lg:text-[24px] font-black tracking-tight leading-snug">
                  <span className="text-white">CỔNG WEBGAME GIÁO DỤC 3D — </span>
                  <span className="text-[#FDE047]">BỘ 10 GAME TƯƠNG TÁC LỚP HỌC</span>
                </h2>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6">
                  <div className="max-w-2xl">
                    <p className="text-white/95 text-sm md:text-[15px] leading-relaxed font-medium">
                      Biến mọi tiết ôn tập Toán, Vật lí, Hóa học, KHTN, Tiểu học – THCS – THPT thành đấu trường 3D cực kỳ sôi động! Dùng chung 1 ngân hàng câu hỏi Word{' '}
                      <span className="font-bold text-amber-200">(.docx)</span>{' '}
                      cho cả 10 game, chơi mượt trực tiếp online trên web hoặc tải bản chạy offline ngay trên laptop của bạn.
                    </p>
                    <p className="mt-2 inline-block rounded-lg bg-amber-300/20 border border-amber-200/60 px-3 py-1.5 text-xs sm:text-[13px] font-bold text-amber-100">
                      🎁 Tặng FULL BỘ SKILL LÀM SLIDE CHUẨN ngay khi kích hoạt thành công Cổng Game 3D (hoặc liên hệ Zalo 0348296773 nhận bộ skill mới nhất)!
                    </p>
                  </div>

                  <div className="shrink-0">
                    <span className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FCD34D] via-[#FBBF24] to-[#F97316] px-5 py-3 text-sm md:text-[15px] font-black text-slate-950 border border-amber-200/80 shadow-lg shadow-slate-900/20 transition-all group-hover:scale-105 group-hover:brightness-105 whitespace-nowrap">
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      <span>VÀO CỔNG GAME 3D ONLINE</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* Hàng 1: Thông tin Kế hoạch bài dạy ↔ Hướng dẫn nhanh */}
          <div className="lg:col-span-2">
            <LessonForm
              subject={subject} setSubject={setSubject}
              grade={grade} setGrade={setGrade}
            />
          </div>

          <div className="hidden lg:block">
            <div className="h-full bg-blue-800 text-white p-5 rounded-xl shadow-md flex flex-col justify-center">
              <h3 className="font-bold text-base mb-3">Hướng dẫn nhanh</h3>
              <ul className="space-y-2.5 text-blue-100 text-[13px] leading-snug">
                <li className="flex items-start gap-2">
                  <span className="bg-blue-600 rounded-full w-5 h-5 shrink-0 flex items-center justify-center text-xs font-semibold mt-0.5">1</span>
                  <span>Chọn môn học và khối lớp.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="bg-blue-600 rounded-full w-5 h-5 shrink-0 flex items-center justify-center text-xs font-semibold mt-0.5">2</span>
                  <span><b className="text-white">Bắt buộc:</b> Tải lên file giáo án (.docx hoặc .pdf).</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="bg-blue-500/60 rounded-full w-5 h-5 shrink-0 flex items-center justify-center text-xs font-semibold mt-0.5">3</span>
                  <span><i className="text-blue-50">Tùy chọn:</i> Tải file PPCT nếu muốn AI tham khảo năng lực cụ thể của trường.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Hàng 2: Tài liệu đầu vào ↔ Miền năng lực số */}
          <div className="lg:col-span-2">
            <ContentInput
              lessonContent={lessonContent}
              setLessonContent={setLessonContent}
              distributionContent={distributionContent}
              setDistributionContent={setDistributionContent}
              onOriginalDocxLoaded={setOriginalDocx}
            />
          </div>

          <div className="hidden lg:block">
            <div className="h-full bg-white p-6 rounded-xl shadow-sm border border-blue-100 flex flex-col">
              <div className="flex items-center mb-4">
                <div className="h-7 w-1 bg-blue-600 rounded-full mr-3"></div>
                <h3 className="font-semibold text-lg text-blue-900">Miền năng lực số</h3>
              </div>
              <div className="flex-1 flex flex-col justify-between gap-2">
                {[
                  "Khai thác dữ liệu và thông tin",
                  "Giao tiếp và Hợp tác",
                  "Sáng tạo nội dung số",
                  "An toàn số",
                  "Giải quyết vấn đề",
                  "Ứng dụng AI"
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-blue-50/60 border border-blue-100/80 text-sm text-slate-700 font-medium">
                    <span className="w-5 h-5 rounded-full bg-blue-600/10 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Hàng 3: Tùy chọn nâng cao + Nút bắt đầu ↔ 7 App SKKN / KHKT / GVG */}
          <div className="lg:col-span-2 flex flex-col gap-5">
            {/* Options Panel */}
            <div className="flex-1 bg-white p-6 rounded-xl shadow-sm border border-sky-200 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center">
                  <Settings2 className="text-sky-600 mr-2" size={20} />
                  <h3 className="font-semibold text-sky-900">Tùy chọn nâng cao</h3>
                </div>
                <span className="inline-flex items-center rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                  Mặc định: Năng lực số ({getNLSProficiencyByGrade(grade).code} • TT 02/2025 &amp; CV 3456)
                </span>
              </div>
              <div className="flex-1 flex flex-col gap-2.5">
                <label className="flex items-start space-x-3 cursor-pointer p-3 bg-sky-50 rounded-lg hover:bg-sky-100 transition-colors border border-sky-200">
                  <input
                    type="checkbox"
                    checked={includeAICompetence}
                    onChange={(e) => setIncludeAICompetence(e.target.checked)}
                    className="w-5 h-5 mt-0.5 text-sky-600 rounded border-sky-400 focus:ring-sky-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2">
                        <Bot size={17} className="text-sky-700 shrink-0" />
                        <span className="text-sm font-medium text-sky-900">Thêm năng lực trí tuệ nhân tạo vào giáo án</span>
                      </div>
                      <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                        Mức B • QĐ 2422 &amp; CV 5588
                      </span>
                    </div>
                    <p className="text-xs text-sky-700 mt-1">Theo QĐ 2422/QĐ-BGDĐT &amp; CV 5588/BGDĐT-GDPT (2026–2027): gắn mạch AI, kiểm chứng sản phẩm AI &amp; khai báo hỗ trợ (hiển thị màu xanh lam)</p>
                  </div>
                </label>

                <label className="flex items-start space-x-3 cursor-pointer p-3 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors border border-purple-200">
                  <input
                    type="checkbox"
                    checked={includeInclusionCompetence}
                    onChange={(e) => { setIncludeInclusionCompetence(e.target.checked); if (!e.target.checked) { setIncludeDigitalCompetenceWithInclusion(false); setInclusionDisabilityTypes([]); setInclusionOtherDescription(''); } }}
                    className="w-5 h-5 mt-0.5 text-purple-600 rounded border-purple-400 focus:ring-purple-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2">
                        <HeartHandshake size={17} className="text-purple-700 shrink-0" />
                        <span className="text-sm font-medium text-purple-900">Thêm năng lực cho giáo án giáo dục hòa nhập</span>
                      </div>
                      <span className="inline-flex items-center rounded-full border border-purple-200 bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                        Mức B* • Khi lớp có KHGDCN
                      </span>
                    </div>
                    <p className="text-xs text-purple-700 mt-1">Theo TT 03/2018/TT-BGDĐT: chỉ bật khi lớp có HS học hòa nhập đã có KHGDCN; ghi &ldquo;Đối với HS theo KHGDCN&rdquo;, bảo mật không nêu tên hay chẩn đoán (hiển thị màu tím)</p>
                  </div>
                </label>

                {includeInclusionCompetence && (
                  <div className="ml-8 rounded-lg border border-purple-200 bg-white p-3 space-y-2">
                    <div>
                      <p className="text-sm font-medium text-purple-900 mb-2">Tích hợp năng lực số (NLS):</p>
                      <div className="flex flex-wrap gap-4">
                        <label className="flex items-center space-x-2 cursor-pointer text-sm text-purple-800">
                          <input
                            type="radio"
                            name="inclusionDigitalCompetence"
                            checked={includeDigitalCompetenceWithInclusion}
                            onChange={() => setIncludeDigitalCompetenceWithInclusion(true)}
                            className="w-4 h-4 text-purple-600 border-purple-300 focus:ring-purple-400"
                          />
                          <span>Có tích hợp NLS</span>
                        </label>
                        <label className="flex items-center space-x-2 cursor-pointer text-sm text-purple-800">
                          <input
                            type="radio"
                            name="inclusionDigitalCompetence"
                            checked={!includeDigitalCompetenceWithInclusion}
                            onChange={() => setIncludeDigitalCompetenceWithInclusion(false)}
                            className="w-4 h-4 text-purple-600 border-purple-300 focus:ring-purple-400"
                          />
                          <span>Không tích hợp NLS</span>
                        </label>
                      </div>
                    </div>
                    <p className="text-sm font-medium text-purple-900 mb-2">Chọn loại khuyết tật của HSKT:</p>
                    {([
                      { value: 'visual' as DisabilityType, label: 'Khuyết tật nhìn (Thị giác)' },
                      { value: 'hearing' as DisabilityType, label: 'Khuyết tật nghe (Thính giác)' },
                      { value: 'mobility' as DisabilityType, label: 'Khuyết tật vận động' },
                      { value: 'intellectual' as DisabilityType, label: 'Khuyết tật trí tuệ / Phát triển' },
                      { value: 'speech' as DisabilityType, label: 'Khuyết tật ngôn ngữ / Giao tiếp' },
                      { value: 'other' as DisabilityType, label: 'Khuyết tật khác' },
                    ]).map(item => (
                      <label key={item.value} className="flex items-center space-x-2 cursor-pointer text-sm text-purple-800 hover:bg-purple-50 rounded px-2 py-1">
                        <input
                          type="checkbox"
                          checked={inclusionDisabilityTypes.includes(item.value)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setInclusionDisabilityTypes(prev => [...prev, item.value]);
                            } else {
                              setInclusionDisabilityTypes(prev => prev.filter(d => d !== item.value));
                              if (item.value === 'other') setInclusionOtherDescription('');
                            }
                          }}
                          className="w-4 h-4 text-purple-600 rounded border-purple-300 focus:ring-purple-400"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                    {inclusionDisabilityTypes.includes('other') && (
                      <textarea
                        value={inclusionOtherDescription}
                        onChange={(e) => setInclusionOtherDescription(e.target.value)}
                        rows={2}
                        placeholder="Mô tả nhu cầu hỗ trợ đặc thù khác theo KHGDCN (không ghi tên riêng HS)..."
                        className="w-full mt-1 rounded-lg border border-purple-300 px-3 py-2 text-sm text-slate-700 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-200"
                      />
                    )}
                  </div>
                )}

                <AdditionalIntegrationsPanel
                  subject={subject}
                  grade={grade}
                  includeAICompetence={includeAICompetence}
                  includeInclusionCompetence={includeInclusionCompetence}
                  value={additionalIntegrations}
                  onChange={setAdditionalIntegrations}
                />

                <div className="pt-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Ngoại ngữ, Song ngữ &amp; Định dạng chuyên biệt
                  </span>
                </div>

                <label className="flex items-start space-x-3 cursor-pointer p-3 bg-green-50 rounded-lg hover:bg-green-100 transition-colors border border-green-200">
                  <input
                    type="checkbox"
                    checked={includeForeignLanguage}
                    onChange={(e) => setIncludeForeignLanguage(e.target.checked)}
                    className="w-5 h-5 mt-0.5 text-green-600 rounded border-green-400 focus:ring-green-500"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Globe size={17} className="text-green-700" />
                      <span className="text-sm font-medium text-green-900">Tích hợp năng lực ngoại ngữ</span>
                    </div>
                    <p className="text-xs text-green-700 mt-1">Tích hợp thuật ngữ tiếng Anh chuyên ngành theo phương pháp CLIL (hiển thị màu xanh lục)</p>
                  </div>
                </label>

                {includeForeignLanguage && (
                  <div className="ml-8 rounded-lg border border-green-200 bg-white p-3">
                    <p className="text-sm font-medium text-green-900 mb-2">Trình độ năng lực ngoại ngữ:</p>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { value: 'A1' as CEFRLevel, label: 'A1 — Nhận biết & Thuật ngữ' },
                        { value: 'A2' as CEFRLevel, label: 'A2 — Đọc hiểu & Thao tác' },
                        { value: 'B1' as CEFRLevel, label: 'B1 — Vận dụng & Giao tiếp' },
                        { value: 'B2' as CEFRLevel, label: 'B2 — Tự chủ & Sản xuất' },
                      ]).map(item => (
                        <label key={item.value} className={`flex items-center space-x-2 cursor-pointer text-sm rounded-lg px-3 py-2 border transition-colors ${
                          foreignLanguageLevel === item.value
                            ? 'bg-green-100 border-green-400 text-green-900 font-medium'
                            : 'bg-white border-green-200 text-green-700 hover:bg-green-50'
                        }`}>
                          <input
                            type="radio"
                            name="cefrLevel"
                            value={item.value}
                            checked={foreignLanguageLevel === item.value}
                            onChange={() => setForeignLanguageLevel(item.value)}
                            className="w-4 h-4 text-green-600 border-green-300 focus:ring-green-400"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex items-start space-x-3 cursor-pointer p-3 bg-emerald-50 rounded-lg hover:bg-emerald-100 transition-colors border border-emerald-200">
                  <input
                    type="checkbox"
                    checked={bilingualMode === 'partial'}
                    onChange={(e) => setBilingualMode(e.target.checked ? 'partial' : 'none')}
                    className="w-5 h-5 mt-0.5 text-emerald-600 rounded border-emerald-400 focus:ring-emerald-500"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Languages size={17} className="text-emerald-700" />
                      <span className="text-sm font-medium text-emerald-900">Tạo song ngữ Việt - Anh một phần giáo án</span>
                    </div>
                    <p className="text-xs text-emerald-700 mt-1">AI ưu tiên phần phù hợp như Khởi động, trò chơi hoặc hoạt động có từ khóa tiếng Anh.</p>
                  </div>
                </label>

                {bilingualMode === 'partial' && (
                  <div className="ml-8 rounded-lg border border-emerald-200 bg-white p-3">
                    <label htmlFor="bilingual-section" className="block text-sm font-medium text-emerald-900 mb-1">
                      Phần muốn tạo song ngữ (không bắt buộc)
                    </label>
                    <textarea
                      id="bilingual-section"
                      value={bilingualSection}
                      onChange={(e) => setBilingualSection(e.target.value)}
                      rows={2}
                      placeholder="Ví dụ: Hoạt động khởi động hoặc Trò chơi ô chữ. Để trống để AI tự chọn."
                      className="w-full rounded-lg border border-emerald-300 px-3 py-2 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                    />
                    <p className="mt-1 text-xs text-slate-500">Nếu để trống, AI sẽ phân tích nội dung và tự chọn phần phù hợp nhất.</p>
                  </div>
                )}

                <a
                  href="https://trolysongngupro.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start space-x-3 cursor-pointer p-3 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  aria-label="Truy cập Trợ lý Song ngữ Pro để tạo song ngữ toàn bộ giáo án"
                >
                  <ExternalLink size={20} className="mt-0.5 shrink-0 text-indigo-700" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Languages size={17} className="text-indigo-700" />
                      <span className="text-sm font-medium text-indigo-900">Tạo song ngữ Việt - Anh toàn bộ giáo án</span>
                    </div>
                    <p className="text-xs text-indigo-700 mt-1">Nhấn để truy cập Trợ lý Song ngữ Pro.</p>
                  </div>
                </a>

                <label className="flex items-start space-x-3 cursor-pointer p-3 bg-rose-50 rounded-lg hover:bg-rose-100 transition-colors border border-rose-200">
                  <input
                    type="checkbox"
                    checked={includeMathKTD}
                    onChange={(e) => setIncludeMathKTD(e.target.checked)}
                    className="w-5 h-5 mt-0.5 text-rose-600 rounded border-rose-400 focus:ring-rose-500"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Calculator size={17} className="text-rose-700" />
                      <span className="text-sm font-medium text-rose-900">Dành cho Toán KTD</span>
                    </div>
                    <p className="text-xs text-rose-700 mt-1">NLS tích hợp vào cột phải mục d) Tổ chức thực hiện (Chuyển giao &amp; Thực hiện), bôi đỏ font Times New Roman, kèm chỉ số NLS từ PPCT</p>
                  </div>
                </label>
              </div>
            </div>

            <div className="space-y-3">
              {/* API Key Config Button */}
              <div className="flex flex-wrap justify-end items-center gap-2.5">
                {!(
                  provider === 'agent-platform'
                    ? isValidGoogleAiApiKey(apiKey)
                    : keyPoolCount > 0 || isValidGoogleAiApiKey(apiKey) || serverProxyAvailable
                ) ? (
                  <span className="text-sm text-orange-600 font-medium animate-pulse">
                    ⚠️ Vui lòng lấy API KEY trước khi sử dụng app
                  </span>
                ) : provider === 'agent-platform' ? (
                  <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-full">
                    Agent Platform • {selectedModel}
                  </span>
                ) : keyPoolCount > 0 ? (
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    {keyPoolCount > 1
                      ? `${keyPoolCount} API key xoay vòng tự động`
                      : '1 API key sẵn sàng'}{' '}
                    • {selectedModel}
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    Server Proxy sẵn sàng • {selectedModel}
                  </span>
                )}
                <button
                  onClick={() => setShowApiKeyModal(true)}
                  className="text-sm text-blue-600 hover:text-blue-800 flex items-center space-x-1 font-medium"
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

              {fallbackNotice && (
                <div className="bg-amber-50 border border-amber-300 text-amber-800 px-4 py-3 rounded-lg text-sm" role="status">
                  <span className="font-semibold">Fallback tự động:</span> {fallbackNotice}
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
                  <span>Đang soạn giáo án... ({elapsedSeconds}s)</span>
                ) : (
                  <>
                    <Sparkles size={24} />
                    <span>BẮT ĐẦU SOẠN GIÁO ÁN</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="hidden lg:block">
            <SkknAppsPromo />
          </div>
        </div>

        {/* Thông báo nổi bật: Trợ lý AI tích hợp trực tiếp trong Word, Excel, PowerPoint */}
        <div className="mt-6 no-print space-y-5">
          {/* Thông báo quà tặng đặc biệt: FULL BỘ SKILL LÀM SLIDE CHUẨN */}
          <div className="rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-[2px] shadow-lg shadow-orange-500/15">
            <div className="rounded-[14px] bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 px-5 py-3.5 md:px-6 md:py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-md">
                  <Gift className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black uppercase tracking-wide text-orange-800">
                    🎁 QUÀ TẶNG ĐẶC BIỆT: TẶNG FULL BỘ SKILL LÀM SLIDE CHUẨN
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-amber-950/90 leading-relaxed mt-0.5">
                    Khi kích hoạt thành công các ứng dụng &amp; tool (<strong>Cổng Game 3D, Tool KHTN AI, Bộ 15 Skill Game 3D, Bộ 84 Skill Video AI</strong>) sẽ tự động hiện link tải Bộ skill làm slide chuẩn — hoặc liên hệ <strong>Zalo 0348296773</strong> để nhận bộ skill mới nhất khi kích hoạt thành công!
                  </p>
                </div>
              </div>
              <a
                href="https://zalo.me/0348296773"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-md hover:brightness-110 transition-all shrink-0 whitespace-nowrap"
              >
                💬 Zalo 0348296773
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <a
            href="https://files.catbox.moe/s0czh1.zip"
            target="_blank"
            rel="noopener noreferrer"
            className="block group relative cursor-pointer overflow-hidden rounded-3xl bg-[#002795] p-[2px] shadow-xl shadow-[#002795]/15 transition-all duration-300 hover:shadow-2xl hover:-translate-y-1"
          >
            <div className="relative rounded-[22px] bg-[#FFD154] p-6 md:p-8 flex flex-col gap-2 text-[#002795]">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-[#002795]/10 px-3.5 py-1 text-xs font-extrabold text-[#002795] border border-[#002795]/25 mb-3">
                  <Sparkles className="w-4 h-4 text-[#002795]" />
                  THÔNG BÁO • TRỢ LÝ AI TÍCH HỢP OFFICE
                </div>
                <h3 className="text-xl sm:text-2xl lg:text-[25px] font-black text-[#002795] leading-snug">
                  TRỢ LÝ AI TÍCH HỢP TRỰC TIẾP TRONG WORD, EXCEL, POWERPOINT
                </h3>
              </div>

              <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 md:gap-6">
                <div className="min-w-0 flex-1">
                  <p className="text-[#002795] text-sm md:text-base font-medium max-w-3xl leading-relaxed">
                    Tải trợ lý AI tích hợp trực tiếp trong Word, Excel, PowerPoint giúp biên soạn giáo án, đề thi, chuyển PDF to Word; trộn đề; phân tích công văn và sinh kế hoạch tương ứng...
                  </p>
                  <p className="mt-2.5 text-xs sm:text-sm text-[#002795] break-all">
                    <span className="font-bold">Link tải:</span>{' '}
                    <span className="font-semibold underline decoration-[#002795]/70 underline-offset-4">
                      https://files.catbox.moe/s0czh1.zip
                    </span>
                  </p>
                  <p className="mt-2 inline-block rounded-lg bg-[#002795]/10 border border-[#002795]/25 px-3 py-1.5 text-xs sm:text-[13px] font-bold text-[#002795]">
                    🎁 Tặng FULL BỘ SKILL LÀM SLIDE CHUẨN ngay khi kích hoạt thành công (hoặc liên hệ Zalo 0348296773 nhận bản mới nhất)!
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 md:self-end">
                  <span className="inline-flex items-center gap-2 rounded-xl bg-[#002795] px-6 py-3.5 text-base font-extrabold text-[#FFD154] shadow-lg shadow-[#002795]/25 transition-all group-hover:scale-105 group-hover:bg-[#001d70] whitespace-nowrap">
                    <Download className="w-5 h-5" />
                    Tải ngay bản v1.6.0
                    <ExternalLink className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </div>
          </a>

          {/* Thông báo nổi bật: Phần mềm PDF sang Word — Chuẩn NĐ 30, Làm đẹp Đề thi & MathType */}
          <a
            href="https://files.catbox.moe/6rjj6c.zip"
            target="_blank"
            rel="noopener noreferrer"
            className="block group relative cursor-pointer overflow-hidden rounded-3xl bg-gradient-to-r from-[#0f766e] via-[#0d9488] to-[#0891b2] p-[2px] shadow-xl shadow-teal-900/15 transition-all duration-300 hover:shadow-2xl hover:-translate-y-1"
          >
            <div className="relative rounded-[22px] bg-gradient-to-br from-[#f0fdfa] via-[#ccfbf1] to-[#e0f2fe] p-6 md:p-7 flex flex-col gap-2 text-[#11423e]">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0f766e] px-3.5 py-1 text-xs font-extrabold text-white shadow-sm">
                    <FileText className="w-3.5 h-3.5 text-amber-300" />
                    TOOL MỚI • PDF SANG WORD CHUYÊN NGHIỆP (v2.1.3)
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-[#0f766e] border border-[#0f766e]/25">
                    🔑 Dùng thử 1 file (≤10 trang) · Vĩnh viễn chỉ 199k/máy
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl lg:text-[24px] font-black text-[#0f4c45] leading-snug">
                  PHẦN MỀM CHUYỂN PDF SANG WORD — CHUẨN NĐ 30, LÀM ĐẸP ĐỀ THI &amp; MATHTYPE
                </h3>
              </div>

              <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 md:gap-6">
                <div className="min-w-0 flex-1">
                  <p className="text-[#134e4a] text-sm md:text-base font-medium max-w-3xl leading-relaxed">
                    Khử triệt để lỗi dính chữ tiếng Việt, tự động bỏ Header/Footer &amp; số trang thừa, giữ nguyên ảnh/bảng thật; chuyển công thức sang <strong>Word Equation (OMML), MathType thật hoặc LaTeX</strong>; tự làm đẹp đề thi trắc nghiệm (tô xanh Câu n., căn lưới A–B–C–D thẳng hàng) và chuẩn hóa <strong>Nghị định 30/2020/NĐ-CP</strong>.
                  </p>
                  <p className="mt-2 text-xs sm:text-sm text-[#0f4c45] break-all">
                    <span className="font-bold">Link tải:</span>{' '}
                    <span className="font-semibold underline decoration-[#0f766e]/70 underline-offset-4">
                      https://files.catbox.moe/6rjj6c.zip
                    </span>
                  </p>
                  <p className="mt-2 inline-block rounded-lg bg-[#0f766e]/10 border border-[#0f766e]/25 px-3 py-1.5 text-xs sm:text-[13px] font-bold text-[#0f4c45]">
                    ⚡ Chạy độc lập Windows (không cần cài Python) · Cập nhật bản mới nhất miễn phí · Zalo 0348.296.773
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 md:self-end">
                  <span className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0f766e] to-[#0d9488] px-6 py-3.5 text-base font-extrabold text-white shadow-lg shadow-teal-900/25 transition-all group-hover:scale-105 group-hover:brightness-110 whitespace-nowrap">
                    <Download className="w-5 h-5" />
                    Tải ngay v2.1.3 (.zip)
                    <ExternalLink className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </div>
          </a>

          {/* Quảng cáo gọn nhẹ 3 Bộ Skill AI */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            <div className="rounded-2xl bg-gradient-to-br from-sky-400 via-cyan-500 to-blue-700 p-[1.5px] shadow-md shadow-sky-900/15 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5">
              <div className="h-full rounded-[15px] bg-gradient-to-br from-[#0c4a6e] via-[#0369a1] to-[#0284c7] p-4 flex flex-col justify-between gap-2.5 text-white">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white border border-white/35">
                      <Gamepad2 className="w-3 h-3 text-amber-300" />
                      BỘ 15 SKILL GAME 3D &amp; 2D
                    </span>
                    <span className="inline-flex items-center rounded-full bg-slate-950/30 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-200 border border-amber-200/40">
                      🔑 Bản quyền theo máy · Cập nhật miễn phí
                    </span>
                  </div>
                  <h3 className="text-[15.5px] sm:text-base font-black text-white leading-snug">
                    Tự tạo Game 3D &amp; 2D — Chạy trên Antigravity &amp; Claude
                  </h3>
                  <p className="mt-1 text-sky-50/95 text-xs sm:text-[13px] leading-relaxed">
                    Game 3D/2D chạy 100% offline: nạp đề Word/KaTeX &amp; tải đề mẫu, Solo Đối Kháng 2 đội, dựng nhân vật Blender gắn 22 xương, bài giảng 3D, phòng thí nghiệm ảo, giọng đọc TTSForFree...
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-sky-100/90">
                    Mở bộ cài xem tính năng &amp; kích hoạt bản quyền tự động 24/7 khi sẵn sàng · Zalo 0348.296.773
                  </p>
                  <p className="mt-1.5 rounded-lg bg-amber-300/15 border border-amber-300/50 px-2.5 py-1.5 text-[11.5px] font-bold text-amber-200">
                    🎁 Tặng FULL BỘ SKILL LÀM SLIDE CHUẨN ngay khi kích hoạt thành công (hoặc Zalo 0348296773 nhận bản mới nhất)!
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href="https://files.catbox.moe/vqmlj8.zip"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-300 to-amber-400 px-3.5 py-2 text-xs sm:text-[13px] font-extrabold text-slate-950 shadow transition-all hover:brightness-105"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải bộ cài (.exe)
                  </a>
                  <a
                    href="https://fullgame3dvip.vercel.app/bo-skill-game/danh-sach-15-skill.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs sm:text-[13px] font-bold text-white border border-white/40 transition-all hover:bg-white/25"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xem skill tiêu biểu
                  </a>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-600 p-[1.5px] shadow-md shadow-purple-900/15 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5">
              <div className="h-full rounded-[15px] bg-gradient-to-br from-[#3b0764] via-[#5b21b6] to-[#7c3aed] p-4 flex flex-col justify-between gap-2.5 text-white">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white border border-white/35">
                      <Film className="w-3 h-3 text-amber-300" />
                      BỘ 84 SKILL VIDEO AI
                    </span>
                    <span className="inline-flex items-center rounded-full bg-slate-950/30 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-200 border border-amber-200/40">
                      🔑 Bản quyền theo máy · Cập nhật miễn phí
                    </span>
                  </div>
                  <h3 className="text-[15.5px] sm:text-base font-black text-white leading-snug">
                    Sản xuất &amp; Edit Video AI từ A–Z — Antigravity &amp; Claude
                  </h3>
                  <p className="mt-1 text-purple-50/95 text-xs sm:text-[13px] leading-relaxed">
                    Dẫn đường từ ảnh/giáo án/đề toán, Toán hình neon &amp; Bảng kính 4K, cắt hàng loạt Short 9:16, YouTube 16:9, hoạt hình người que, kiểm chứng lịch sử, đạo diễn Veo 3/Dola AI, nhạc Suno AI...
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-purple-100/90">
                    Mở bộ cài xem tính năng &amp; kích hoạt bản quyền tự động 24/7 khi sẵn sàng · Zalo 0348.296.773
                  </p>
                  <p className="mt-1.5 rounded-lg bg-amber-300/15 border border-amber-300/50 px-2.5 py-1.5 text-[11.5px] font-bold text-amber-200">
                    🎁 Tặng FULL BỘ SKILL LÀM SLIDE CHUẨN ngay khi kích hoạt thành công (hoặc Zalo 0348296773 nhận bản mới nhất)!
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href="https://files.catbox.moe/lfxt8f.zip"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-300 to-amber-400 px-3.5 py-2 text-xs sm:text-[13px] font-extrabold text-slate-950 shadow transition-all hover:brightness-105"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải bộ cài (.exe)
                  </a>
                  <a
                    href="https://fullgame3dvip.vercel.app/bo-skill-video/danh-sach-84-skill.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs sm:text-[13px] font-bold text-white border border-white/40 transition-all hover:bg-white/25"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xem skill tiêu biểu
                  </a>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-600 p-[1.5px] shadow-md shadow-teal-900/15 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5">
              <div className="h-full rounded-[15px] bg-gradient-to-br from-[#064e3b] via-[#0f766e] to-[#0d9488] p-4 flex flex-col justify-between gap-2.5 text-white">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white border border-white/35">
                      <Globe className="w-3 h-3 text-amber-300" />
                      BỘ 16 SKILL WEBAPP GIÁO DỤC
                    </span>
                    <span className="inline-flex items-center rounded-full bg-slate-950/30 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-200 border border-amber-200/40">
                      🔑 Bản quyền theo máy · Cập nhật miễn phí
                    </span>
                  </div>
                  <h3 className="text-[15.5px] sm:text-base font-black text-white leading-snug">
                    Tự tạo WebApp Dạy &amp; Học — Phân quyền Firebase · Antigravity &amp; Claude
                  </h3>
                  <p className="mt-1 text-emerald-50/95 text-xs sm:text-[13px] leading-relaxed">
                    WebApp ôn tập, giao bài về nhà, Tổ chuyên môn (duyệt KHBD 3 cấp, dự giờ CV 5555), Sổ tay GVCN &amp; Phụ huynh, phòng thí nghiệm ảo, bài giảng 3D, phân quyền Firebase + 3 bộ Rules bảo mật, nạp/xuất Word KaTeX, Excel, QR, AI Gemini BYOK...
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-emerald-100/90">
                    Mở bộ cài xem tính năng &amp; kích hoạt bản quyền tự động 24/7 khi sẵn sàng · Zalo 0348.296.773
                  </p>
                  <p className="mt-1.5 rounded-lg bg-amber-300/15 border border-amber-300/50 px-2.5 py-1.5 text-[11.5px] font-bold text-amber-200">
                    ⚡ Chạy chuẩn 16/16 lệnh / trên Claude Code &amp; Antigravity · Chế độ kép Demo Offline + Firebase Cloud!
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href="https://files.catbox.moe/bnnivs.zip"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-300 to-amber-400 px-3.5 py-2 text-xs sm:text-[13px] font-extrabold text-slate-950 shadow transition-all hover:brightness-105"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải bộ cài (.exe)
                  </a>
                  <a
                    href="https://fullgame3dvip.vercel.app/bo-skill-webapp/danh-sach-16-skill.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs sm:text-[13px] font-bold text-white border border-white/40 transition-all hover:bg-white/25"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xem skill tiêu biểu
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Result Section */}
        <div className="mt-8" ref={resultSectionRef}>
          <ResultDisplay
            result={result}
            loading={loading}
            originalDocx={originalDocx}
            progress={progress}
            progressText={progressText}
            progressDetail={progressDetail}
            activeModel={activeRunningModel}
            elapsedSeconds={elapsedSeconds}
            fallbackNotice={fallbackNotice}
            onCancel={handleCancelProcess}
            bilingualMode={bilingualMode}
            includeMathKTD={includeMathKTD}
          />
        </div>
      </main>

      {/* Footer Promotion */}
      <footer className="bg-slate-800 text-slate-300 py-8 px-4 mt-auto border-t border-slate-700 no-print">
        <div className="max-w-5xl mx-auto text-center">
          <div className="mb-6 p-6 bg-gradient-to-r from-blue-900/40 to-indigo-900/40 rounded-2xl border border-blue-500/20 backdrop-blur-sm space-y-4">
            <p className="font-semibold text-base md:text-lg text-blue-100 leading-relaxed">
              Để cập nhật các tool AI mới nhất dành cho GV truy cập:{' '}
              <a
                href="https://giaovienai.vercel.app/"
                target="_blank"
                rel="noreferrer"
                className="text-yellow-400 hover:text-yellow-300 underline underline-offset-4 break-all transition-colors"
              >
                https://giaovienai.vercel.app/
              </a>
            </p>
            <p className="font-semibold text-base md:text-lg text-blue-100 leading-relaxed">
              Để soạn giáo án CV5512 +NCBH+STEM truy cập:{' '}
              <a
                href="https://sinhgiaoanpro.vercel.app/"
                target="_blank"
                rel="noreferrer"
                className="text-yellow-400 hover:text-yellow-300 underline underline-offset-4 break-all transition-colors"
              >
                https://sinhgiaoanpro.vercel.app/
              </a>
            </p>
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
        onClose={() => {
          syncKeyState();
          setShowApiKeyModal(false);
        }}
        initialKey={apiKey}
        initialModel={selectedModel}
        initialProvider={provider}
      />
    </div>
  );
};

export default App;
