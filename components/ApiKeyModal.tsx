import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    AlertCircle, Check, CheckCircle2, Clock, Cpu, ExternalLink,
    FlaskConical, Globe, Key, Loader2, Plus, RefreshCw, Save,
    Server, ShieldCheck, Sparkles, Trash2, X, Zap,
} from 'lucide-react';
import {
    AGENT_PLATFORM_MODEL_OPTIONS,
    DEFAULT_AGENT_PLATFORM_MODEL,
    DEFAULT_GEMINI_MODEL,
    FALLBACK_GEMINI_MODELS,
    GEMINI_MODEL_OPTIONS,
    GEMINI_MODEL_STORAGE_KEY,
    LEGACY_GEMINI_MODEL_STORAGE_KEYS,
    apiKeyManager,
    checkServerProxyAvailable,
    getServerProxyStatus,
    isValidGoogleAiApiKey,
    normalizeGoogleAiApiKey,
    testApiKey,
    type AiProvider,
    type ApiKeyInfo,
    type ServerProxyStatus,
} from '../services/googleAiApi';

interface ApiKeyModalProps {
    isOpen: boolean;
    onSave: (key: string, model?: string, provider?: AiProvider) => void;
    onClose: () => void;
    initialKey?: string;
    initialModel?: string;
    initialProvider?: AiProvider;
}

const getModelIcon = (modelId: string) => {
    if (modelId.startsWith('gemini-4')) return Sparkles;
    if (modelId.includes('pro')) return Sparkles;
    if (modelId.includes('lite')) return Zap;
    return Cpu;
};

const formatDurationShort = (ms: number): string => {
    const totalSec = Math.max(1, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return min > 0 ? `${min}p ${sec}s` : `${sec}s`;
};

const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
    isOpen,
    onSave,
    onClose,
    initialModel = DEFAULT_GEMINI_MODEL,
    initialProvider,
}) => {
    const [provider, setProvider] = useState<AiProvider>(initialProvider || apiKeyManager.getProvider());
    const [selectedModel, setSelectedModel] = useState<string>(initialModel);

    // Tab Gemini: Kho nhiều key xoay vòng
    const [bulkKeyInput, setBulkKeyInput] = useState('');
    const [poolKeys, setPoolKeys] = useState<ApiKeyInfo[]>([]);
    const [currentPoolIndex, setCurrentPoolIndex] = useState<number>(0);
    const [bulkFeedback, setBulkFeedback] = useState<{ ok: boolean; text: string } | null>(null);
    const [testingKey, setTestingKey] = useState<string | null>(null);
    const [isTestingAll, setIsTestingAll] = useState(false);
    const [keyTestResults, setKeyTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});

    // Tab Agent Platform: 1 key riêng tách biệt
    const [agentApiKey, setAgentApiKey] = useState('');
    const [showAgentKey, setShowAgentKey] = useState(false);
    const [isTestingAgent, setIsTestingAgent] = useState(false);
    const [agentTestResult, setAgentTestResult] = useState<{ ok: boolean; title: string; message: string } | null>(null);

    // Server proxy (/api/gemini)
    const [serverProxy, setServerProxy] = useState<ServerProxyStatus>(() => getServerProxyStatus());
    const [keyError, setKeyError] = useState<string | null>(null);

    const refreshPoolState = useCallback(() => {
        setPoolKeys(apiKeyManager.getAllKeys());
        setCurrentPoolIndex(apiKeyManager.getCurrentIndex());
    }, []);

    useEffect(() => {
        if (!isOpen) return;

        LEGACY_GEMINI_MODEL_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
        const activeProv = initialProvider || apiKeyManager.getProvider();
        setProvider(activeProv);
        setAgentApiKey(apiKeyManager.getAgentPlatformKey());

        const savedModel = localStorage.getItem(GEMINI_MODEL_STORAGE_KEY) || initialModel;
        const options = activeProv === 'agent-platform' ? AGENT_PLATFORM_MODEL_OPTIONS : GEMINI_MODEL_OPTIONS;
        const defaultM = activeProv === 'agent-platform' ? DEFAULT_AGENT_PLATFORM_MODEL : DEFAULT_GEMINI_MODEL;
        setSelectedModel(options.some((o) => o.id === savedModel) ? savedModel : defaultM);

        setBulkKeyInput('');
        setBulkFeedback(null);
        setAgentTestResult(null);
        setKeyError(null);
        refreshPoolState();
        checkServerProxyAvailable().then(setServerProxy);
    }, [isOpen, initialModel, initialProvider, refreshPoolState]);

    useEffect(() => {
        if (!isOpen || provider !== 'gemini') return;
        const timer = setInterval(refreshPoolState, 2000);
        return () => clearInterval(timer);
    }, [isOpen, provider, refreshPoolState]);

    const handleProviderChange = (nextProv: AiProvider) => {
        setProvider(nextProv);
        setKeyError(null);
        setBulkFeedback(null);
        setAgentTestResult(null);

        if (nextProv === 'agent-platform') {
            setAgentApiKey(apiKeyManager.getAgentPlatformKey());
        } else {
            refreshPoolState();
        }

        const options = nextProv === 'agent-platform' ? AGENT_PLATFORM_MODEL_OPTIONS : GEMINI_MODEL_OPTIONS;
        const defaultM = nextProv === 'agent-platform' ? DEFAULT_AGENT_PLATFORM_MODEL : DEFAULT_GEMINI_MODEL;
        if (!options.some((o) => o.id === selectedModel)) {
            setSelectedModel(defaultM);
        }
    };

    const handleAddBulkKeys = () => {
        if (!bulkKeyInput.trim()) {
            setBulkFeedback({ ok: false, text: 'Hãy dán ít nhất 1 API key (AIzaSy... hoặc AQ...) vào ô phía trên.' });
            return;
        }
        const res = apiKeyManager.addKeysBulk(bulkKeyInput);
        refreshPoolState();
        setKeyError(null);

        if (res.added > 0) {
            setBulkKeyInput('');
            const extras: string[] = [];
            if (res.duplicates > 0) extras.push(`bỏ qua ${res.duplicates} key trùng`);
            if (res.invalid > 0) extras.push(`${res.invalid} dòng sai định dạng`);
            if (res.limitReached > 0) extras.push(`${res.limitReached} key vượt giới hạn ${apiKeyManager.getMaxKeys()}`);
            setBulkFeedback({
                ok: true,
                text: `✅ Đã thêm ${res.added} API key vào kho xoay vòng${extras.length ? ` (${extras.join(', ')})` : ''}. Tổng hiện có: ${res.total} key.`,
            });
            if (res.addedKeys[0] && !apiKeyManager.hasAvailableKeys()) {
                apiKeyManager.setActiveKey(res.addedKeys[0]);
                refreshPoolState();
            }
        } else {
            const reasons: string[] = [];
            if (res.duplicates > 0) reasons.push(`${res.duplicates} key đã tồn tại`);
            if (res.invalid > 0) reasons.push(`${res.invalid} key sai định dạng (AIza... hoặc AQ...)`);
            if (res.limitReached > 0) reasons.push(`đã đạt tối đa ${apiKeyManager.getMaxKeys()} key`);
            setBulkFeedback({
                ok: false,
                text: `⚠️ Không thêm được key mới: ${reasons.join(', ') || 'chưa nhận diện được key hợp lệ'}.`,
            });
        }
    };

    const handleTestSingleKey = async (keyInfo: ApiKeyInfo) => {
        setTestingKey(keyInfo.key);
        try {
            const res = await testApiKey(keyInfo.key, 'gemini', selectedModel);
            if (res.ok) {
                apiKeyManager.resetKey(keyInfo.key);
                setKeyTestResults((prev) => ({
                    ...prev,
                    [keyInfo.key]: { ok: true, message: `Hoạt động tốt (${res.model || selectedModel})` },
                }));
            } else {
                if (res.errorType === 'INVALID_API_KEY') {
                    apiKeyManager.markKeyError(keyInfo.key, 'INVALID_API_KEY', selectedModel);
                } else if (res.errorType === 'QUOTA_EXCEEDED' || res.errorType === 'RATE_LIMIT') {
                    apiKeyManager.markKeyModelQuotaError(keyInfo.key, selectedModel, res.errorType);
                }
                setKeyTestResults((prev) => ({
                    ...prev,
                    [keyInfo.key]: { ok: false, message: res.title },
                }));
            }
            refreshPoolState();
        } finally {
            setTestingKey(null);
        }
    };

    const handleTestAllKeys = async () => {
        const all = apiKeyManager.getAllKeys();
        if (all.length === 0) {
            setBulkFeedback({ ok: false, text: 'Chưa có API key nào trong kho để kiểm tra.' });
            return;
        }
        setIsTestingAll(true);
        setBulkFeedback(null);
        let okCount = 0;
        try {
            for (const item of all) {
                setTestingKey(item.key);
                const res = await testApiKey(item.key, 'gemini', selectedModel);
                if (res.ok) {
                    okCount++;
                    apiKeyManager.resetKey(item.key);
                    setKeyTestResults((prev) => ({
                        ...prev,
                        [item.key]: { ok: true, message: `OK (${res.model || selectedModel})` },
                    }));
                } else {
                    if (res.errorType === 'INVALID_API_KEY') {
                        apiKeyManager.markKeyError(item.key, 'INVALID_API_KEY', selectedModel);
                    } else if (res.errorType === 'QUOTA_EXCEEDED' || res.errorType === 'RATE_LIMIT') {
                        apiKeyManager.markKeyModelQuotaError(item.key, selectedModel, res.errorType);
                    }
                    setKeyTestResults((prev) => ({
                        ...prev,
                        [item.key]: { ok: false, message: res.title },
                    }));
                }
                refreshPoolState();
            }
            setBulkFeedback({
                ok: okCount > 0,
                text: okCount > 0
                    ? `🧪 Kiểm tra xong: ${okCount}/${all.length} API key đang hoạt động tốt với ${selectedModel}.`
                    : `⚠️ Không có key nào vượt qua kiểm tra với ${selectedModel} (có thể hết quota hoặc sai key).`,
            });
        } finally {
            setTestingKey(null);
            setIsTestingAll(false);
        }
    };

    const handleTestAgentKey = async () => {
        const clean = normalizeGoogleAiApiKey(agentApiKey);
        setAgentTestResult(null);
        if (!clean || !isValidGoogleAiApiKey(clean)) {
            setKeyError('Vui lòng nhập Agent Platform API Key hợp lệ (AIza... hoặc AQ...) trước khi kiểm tra.');
            return;
        }
        setKeyError(null);
        setIsTestingAgent(true);
        try {
            const res = await testApiKey(clean, 'agent-platform', selectedModel);
            setAgentTestResult({ ok: res.ok, title: res.title, message: res.message });
        } finally {
            setIsTestingAgent(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (provider === 'agent-platform') {
            const clean = normalizeGoogleAiApiKey(agentApiKey);
            if (!isValidGoogleAiApiKey(clean)) {
                setKeyError('Agent Platform API Key không hợp lệ (bắt đầu bằng AIza... hoặc AQ...).');
                return;
            }
            const validM = AGENT_PLATFORM_MODEL_OPTIONS.some((o) => o.id === selectedModel)
                ? selectedModel
                : DEFAULT_AGENT_PLATFORM_MODEL;
            apiKeyManager.saveAgentPlatformKey(clean);
            apiKeyManager.setProvider('agent-platform');
            onSave(clean, validM, 'agent-platform');
            return;
        }

        // Tab Gemini: nếu user dán key vào ô textarea mà chưa bấm "+ Thêm vào kho", tự thêm luôn
        if (bulkKeyInput.trim()) {
            const bulkRes = apiKeyManager.addKeysBulk(bulkKeyInput);
            refreshPoolState();
            if (bulkRes.added === 0 && bulkRes.duplicates === 0 && apiKeyManager.getAllKeys().length === 0) {
                setKeyError('API Key vừa dán không đúng định dạng (bắt đầu bằng AIza... hoặc AQ...).');
                return;
            }
            setBulkKeyInput('');
        }

        const validM = GEMINI_MODEL_OPTIONS.some((o) => o.id === selectedModel)
            ? selectedModel
            : DEFAULT_GEMINI_MODEL;
        const activeKey = apiKeyManager.getActiveKey(validM) || apiKeyManager.getAllKeys()[0]?.key || '';

        if (!activeKey && !serverProxy.available) {
            setKeyError('Vui lòng thêm ít nhất 1 Gemini API Key vào kho (khuyên dùng 2–5 key để tự xoay vòng).');
            return;
        }

        apiKeyManager.setProvider('gemini');
        onSave(activeKey, validM, 'gemini');
    };

    const stats = useMemo(() => apiKeyManager.getKeyStats(), [poolKeys]);

    if (!isOpen) return null;

    const modelOptions = provider === 'agent-platform' ? AGENT_PLATFORM_MODEL_OPTIONS : GEMINI_MODEL_OPTIONS;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
                {/* Header */}
                <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-4 text-white shrink-0">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
                                <Key className="text-white" size={22} />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold">Thiết lập Model &amp; Kho API Key Xoay Vòng</h3>
                                <p className="text-xs text-blue-100">
                                    Mặc định Gemini 4 Hydrogen (Miễn phí) • Hỗ trợ tối đa {apiKeyManager.getMaxKeys()} key chống hết quota 429
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Đóng cửa sổ cấu hình"
                            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/15 transition-colors"
                        >
                            <X size={22} />
                        </button>
                    </div>

                    {/* Provider switcher */}
                    <div className="mt-4 grid grid-cols-2 gap-2 bg-black/15 p-1 rounded-xl text-xs sm:text-sm font-medium">
                        <button
                            type="button"
                            onClick={() => handleProviderChange('gemini')}
                            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg transition-all ${
                                provider === 'gemini'
                                    ? 'bg-white text-blue-700 shadow-sm font-semibold'
                                    : 'text-white/90 hover:bg-white/10'
                            }`}
                        >
                            <Globe size={16} />
                            <span>Gemini API (Free Tier)</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleProviderChange('agent-platform')}
                            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg transition-all ${
                                provider === 'agent-platform'
                                    ? 'bg-white text-purple-700 shadow-sm font-semibold'
                                    : 'text-white/90 hover:bg-white/10'
                            }`}
                        >
                            <Server size={16} />
                            <span>Agent Platform API</span>
                        </button>
                    </div>
                </div>

                {/* Body */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
                    {/* 1. Model Selection */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-800 mb-2.5">
                            1. Chọn Model AI ưu tiên
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {modelOptions.map((model) => {
                                const IconComponent = getModelIcon(model.id);
                                const isSelected = selectedModel === model.id;
                                return (
                                    <button
                                        key={model.id}
                                        type="button"
                                        onClick={() => setSelectedModel(model.id)}
                                        className={`flex items-start p-3 rounded-xl border-2 text-left transition-all ${
                                            isSelected
                                                ? provider === 'agent-platform'
                                                    ? 'border-purple-500 bg-purple-50'
                                                    : 'border-blue-500 bg-blue-50'
                                                : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        <div
                                            className={`p-1.5 rounded-lg mr-2.5 shrink-0 mt-0.5 ${
                                                isSelected
                                                    ? provider === 'agent-platform'
                                                        ? 'bg-purple-600 text-white'
                                                        : 'bg-blue-600 text-white'
                                                    : 'bg-slate-100 text-slate-600'
                                            }`}
                                        >
                                            <IconComponent size={16} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span
                                                    className={`font-semibold text-sm ${
                                                        isSelected
                                                            ? provider === 'agent-platform'
                                                                ? 'text-purple-800'
                                                                : 'text-blue-800'
                                                            : 'text-slate-800'
                                                    }`}
                                                >
                                                    {model.name}
                                                </span>
                                                {model.badge && (
                                                    <span
                                                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                                            model.isDefault
                                                                ? 'bg-emerald-100 text-emerald-700'
                                                                : model.paid
                                                                    ? 'bg-amber-100 text-amber-800'
                                                                    : 'bg-blue-100 text-blue-700'
                                                        }`}
                                                    >
                                                        {model.badge}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{model.desc}</p>
                                        </div>
                                        {isSelected && (
                                            <div
                                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                                    provider === 'agent-platform' ? 'bg-purple-600' : 'bg-blue-600'
                                                }`}
                                            >
                                                <Check className="w-3 h-3 text-white" />
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                        {provider === 'gemini' && (
                            <p className="mt-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                                💡 <strong>Chống hết quota 2 tầng:</strong> Khi 1 key hết lượt trên model đang chọn, app tự xoay sang key dự phòng kế tiếp trên <em>cùng model</em>; hết tất cả key trên model đó mới tự chuyển sang model miễn phí kế tiếp (6 model × N key).
                            </p>
                        )}
                    </div>

                    {/* 2. API Key Pool / Agent Platform Key */}
                    {provider === 'gemini' ? (
                        <div className="border-t border-slate-200 pt-4 space-y-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="text-sm font-semibold text-slate-800">
                                    🔑 2. Kho Gemini API Key Xoay Vòng (tối đa {apiKeyManager.getMaxKeys()} key)
                                </label>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">
                                        {stats.active} sẵn sàng
                                    </span>
                                    {stats.cooldown > 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">
                                            {stats.cooldown} tạm nghỉ
                                        </span>
                                    )}
                                    {stats.error > 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">
                                            {stats.error} lỗi
                                        </span>
                                    )}
                                </div>
                            </div>

                            {serverProxy.available && (
                                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 text-xs text-emerald-800">
                                    <ShieldCheck size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                                    <span>
                                        <strong>Kho key dự phòng bảo mật trên máy chủ đang bật ({serverProxy.keyCount} key ẩn).</strong>{' '}
                                        Bạn có thể dùng ngay hoặc dán thêm key cá nhân bên dưới để ưu tiên dùng trước.
                                    </span>
                                </div>
                            )}

                            {stats.envTotal > 0 && (
                                <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl flex items-start gap-2 text-xs text-sky-800">
                                    <ShieldCheck size={16} className="text-sky-600 shrink-0 mt-0.5" />
                                    <span>
                                        Đã nạp ngầm <strong>{stats.envTotal} API key dự phòng</strong> từ cấu hình môi trường (tự ẩn giá trị key).
                                    </span>
                                </div>
                            )}

                            {/* Bulk paste box */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-700">
                                        Dán 1 hoặc nhiều API Key (mỗi dòng 1 key, hoặc cách nhau dấu phẩy):
                                    </span>
                                    <span className="text-[11px] text-slate-500">AIzaSy... &amp; AQ...</span>
                                </div>
                                <textarea
                                    rows={3}
                                    value={bulkKeyInput}
                                    onChange={(e) => {
                                        setBulkKeyInput(e.target.value);
                                        setBulkFeedback(null);
                                        setKeyError(null);
                                    }}
                                    placeholder={'Dán nhiều API key từ nhiều Gmail để không lo hết quota:\nAIzaSy...key1\nAIzaSy...key2\nAIzaSy...key3'}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-xs font-mono resize-y"
                                />

                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleAddBulkKeys}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                                    >
                                        <Plus size={14} />
                                        Thêm vào kho xoay vòng
                                    </button>
                                    {poolKeys.length > 0 && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={handleTestAllKeys}
                                                disabled={isTestingAll || testingKey !== null}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-blue-300 text-blue-700 bg-white hover:bg-blue-50 disabled:opacity-50"
                                            >
                                                {isTestingAll ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />}
                                                {isTestingAll ? 'Đang kiểm tra...' : 'Kiểm tra tất cả'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    apiKeyManager.resetAllKeys();
                                                    setKeyTestResults({});
                                                    refreshPoolState();
                                                    setBulkFeedback({ ok: true, text: '🔄 Đã reset trạng thái tất cả key về Sẵn sàng.' });
                                                }}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 text-emerald-700 bg-white hover:bg-emerald-50"
                                            >
                                                <RefreshCw size={13} />
                                                Reset tất cả
                                            </button>
                                        </>
                                    )}
                                </div>

                                {bulkFeedback && (
                                    <div
                                        className={`p-2.5 rounded-lg text-xs font-medium border ${
                                            bulkFeedback.ok
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                : 'bg-amber-50 border-amber-200 text-amber-800'
                                        }`}
                                    >
                                        {bulkFeedback.text}
                                    </div>
                                )}
                            </div>

                            {/* Pool key list */}
                            {poolKeys.length > 0 && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-slate-700">
                                            Danh sách key trong kho ({poolKeys.length} key — bấm &quot;Dùng&quot; để đặt ưu tiên #1):
                                        </span>
                                        {stats.userTotal > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (window.confirm('Xóa toàn bộ các API key bạn đã nhập?')) {
                                                        apiKeyManager.clearAllUserKeys();
                                                        setKeyTestResults({});
                                                        refreshPoolState();
                                                    }
                                                }}
                                                className="text-[11px] text-red-500 hover:text-red-700 hover:underline"
                                            >
                                                Xóa tất cả key của tôi
                                            </button>
                                        )}
                                    </div>

                                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                                        {poolKeys.map((keyInfo, idx) => {
                                            const isCurrent = idx === currentPoolIndex;
                                            const isEnv = keyInfo.source === 'env';
                                            const masked = apiKeyManager.maskKey(keyInfo.key);
                                            const activeModelCds = apiKeyManager.getActiveModelCooldowns(keyInfo.key);
                                            const cdModelCount = Object.keys(activeModelCds).length;
                                            const soonestCdMs = keyInfo.cooldownUntil
                                                ? Math.max(0, keyInfo.cooldownUntil - Date.now())
                                                : cdModelCount > 0
                                                    ? Math.min(...Object.values(activeModelCds))
                                                    : 0;
                                            const testRes = keyTestResults[keyInfo.key];
                                            const isTestingThis = testingKey === keyInfo.key;

                                            return (
                                                <div
                                                    key={keyInfo.key}
                                                    className={`p-2.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                                        isCurrent && keyInfo.status === 'active'
                                                            ? 'border-blue-400 bg-blue-50/70'
                                                            : keyInfo.status === 'error'
                                                                ? 'border-red-200 bg-red-50/50'
                                                                : keyInfo.status === 'cooldown'
                                                                    ? 'border-amber-200 bg-amber-50/50'
                                                                    : 'border-slate-200 bg-white'
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="font-semibold text-xs text-slate-800">{keyInfo.name}</span>
                                                            <span className="font-mono text-[11px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                                                {masked}
                                                            </span>
                                                            {isEnv && (
                                                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                                                                    Hệ thống (ẩn)
                                                                </span>
                                                            )}
                                                            {isCurrent && keyInfo.status === 'active' && (
                                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-600 text-white">
                                                                    Đang ưu tiên
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                                                            {keyInfo.status === 'error' ? (
                                                                <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                                                                    <AlertCircle size={12} /> Key lỗi / không hợp lệ
                                                                </span>
                                                            ) : keyInfo.status === 'cooldown' ? (
                                                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                                                    <Clock size={12} /> Tạm nghỉ hết quota ({soonestCdMs > 0 ? `còn ${formatDurationShort(soonestCdMs)}` : 'sắp mở lại'})
                                                                </span>
                                                            ) : cdModelCount > 0 ? (
                                                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                                                    <Clock size={12} /> Hết lượt {cdModelCount}/{FALLBACK_GEMINI_MODELS.length} model (còn {FALLBACK_GEMINI_MODELS.length - cdModelCount} model dùng được)
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                                                    <CheckCircle2 size={12} /> Sẵn sàng
                                                                </span>
                                                            )}

                                                            {testRes && (
                                                                <span className={`font-medium ${testRes.ok ? 'text-emerald-700' : 'text-red-600'}`}>
                                                                    • {testRes.message}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {!isCurrent && keyInfo.status !== 'error' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    apiKeyManager.setActiveKey(keyInfo.key);
                                                                    refreshPoolState();
                                                                }}
                                                                className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-blue-300 text-blue-700 bg-white hover:bg-blue-50"
                                                            >
                                                                Dùng
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={isTestingThis || isTestingAll}
                                                            onClick={() => handleTestSingleKey(keyInfo)}
                                                            className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-50"
                                                        >
                                                            {isTestingThis ? '...' : 'Test'}
                                                        </button>
                                                        {(keyInfo.status !== 'active' || cdModelCount > 0) && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    apiKeyManager.resetKey(keyInfo.key);
                                                                    refreshPoolState();
                                                                }}
                                                                title="Kích hoạt lại key"
                                                                className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 bg-white hover:bg-emerald-50"
                                                            >
                                                                <RefreshCw size={13} />
                                                            </button>
                                                        )}
                                                        {!isEnv && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    apiKeyManager.removeKey(keyInfo.key);
                                                                    refreshPoolState();
                                                                }}
                                                                title="Xóa key"
                                                                className="p-1.5 rounded-lg border border-red-200 text-red-600 bg-white hover:bg-red-50"
                                                            >
                                                                <Trash2 size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="border-t border-slate-200 pt-4 space-y-3">
                            <label className="block text-sm font-semibold text-purple-800">
                                🔑 2. Agent Platform API Key
                            </label>
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <input
                                        type={showAgentKey ? 'text' : 'password'}
                                        value={agentApiKey}
                                        onChange={(e) => {
                                            setAgentApiKey(e.target.value);
                                            setAgentTestResult(null);
                                            setKeyError(null);
                                        }}
                                        placeholder="AQ... hoặc AIzaSy..."
                                        className="w-full p-2.5 pr-14 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-mono text-sm"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowAgentKey(!showAgentKey)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-700"
                                    >
                                        {showAgentKey ? 'Ẩn' : 'Hiện'}
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleTestAgentKey}
                                    disabled={isTestingAgent}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-purple-300 text-purple-700 bg-purple-50 hover:bg-purple-100 disabled:opacity-50 shrink-0"
                                >
                                    {isTestingAgent ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                    Kiểm tra
                                </button>
                            </div>
                            {agentTestResult && (
                                <div
                                    className={`p-3 rounded-xl text-xs border ${
                                        agentTestResult.ok
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                            : 'bg-red-50 border-red-200 text-red-700'
                                    }`}
                                >
                                    <strong>{agentTestResult.title}:</strong> {agentTestResult.message}
                                </div>
                            )}
                            <p className="text-xs text-slate-500">
                                Lấy Agent Platform API Key tại{' '}
                                <a
                                    href="https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-purple-700 underline font-medium"
                                >
                                    Google Cloud Console (Express Mode)
                                </a>
                                . Key được lưu tách biệt hoàn toàn với Gemini API.
                            </p>
                        </div>
                    )}

                    {keyError && (
                        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{keyError}</span>
                        </div>
                    )}

                    {/* Links gốc của app */}
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                        <a
                            href="https://aistudio.google.com/apikey"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 hover:underline font-medium"
                        >
                            <ExternalLink size={13} />
                            Lấy API key miễn phí tại Google AI Studio
                        </a>
                        <a
                            href="https://drive.google.com/drive/folders/1G6eiVeeeEvsYgNk2Om7FEybWf30EP1HN?usp=drive_link"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600 hover:underline"
                        >
                            📖 Xem hướng dẫn chi tiết cách lấy API key
                        </a>
                    </div>

                    {/* Footer buttons */}
                    <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                        >
                            Đóng
                        </button>
                        <button
                            type="submit"
                            className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-lg font-medium transition-all shadow-lg shadow-blue-500/30 text-sm"
                        >
                            <Save size={16} />
                            <span>Lưu cấu hình</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ApiKeyModal;
