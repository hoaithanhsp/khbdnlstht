import { GoogleGenAI, ThinkingLevel } from '@google/genai';

/**
 * Google AI API & Multi-Key Rotation Manager (v5.0 — 24/11/2026 theo api.md)
 * - Mặc định Gemini 4 Hydrogen (GA 11/2026, Free Tier) + 6 model Free Tier sạch
 * - Xoay vòng tối đa 30 API key với cooldown riêng theo từng cặp (key, model)
 * - Fallback 2 tầng (Multi-Key × 6 Free Tier Models) + Server Proxy /api/gemini + Short RPM Wait
 * - Hỗ trợ dual-provider tách biệt tuyệt đối: Gemini API & Agent Platform API
 */

export type AiProvider = 'gemini' | 'agent-platform';

// ═══════════ STORAGE KEYS & MIGRATION (api.md §V) ═══════════
export const GOOGLE_AI_API_KEY_STORAGE_KEY = 'gemini_api_key';
export const GEMINI_API_KEYS_STORAGE_KEY = 'gemini_api_keys';
export const AGENT_PLATFORM_API_KEY_STORAGE_KEY = 'agent_platform_api_key';
export const GOOGLE_AI_PROVIDER_STORAGE_KEY = 'google_ai_provider';
export const LEGACY_GOOGLE_AI_API_KEY_STORAGE_KEY = 'GEMINI_API_KEY';

export const GEMINI_MODEL_STORAGE_KEY = 'gemini_model_id_v4';
export const LEGACY_GEMINI_MODEL_STORAGE_KEY = 'gemini_model_id_v38';
export const LEGACY_GEMINI_MODEL_STORAGE_KEYS: readonly string[] = [
  'gemini_model_id_v38',
  'GEMINI_MODEL_ID',
  'selected_model',
];

// ═══════════ VALIDATION & MASKING (api.md) ═══════════
export const GOOGLE_AI_API_KEY_PATTERN = /^(?:AIza|AQ)\S{10,}$/;

export const normalizeGoogleAiApiKey = (key: string): string => {
  return (key || '')
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/^(?:(?:vite_)?(?:gemini_|agent_platform_)?api[_-]?key|key)\s*[=:]\s*/i, '')
    .replace(/^['"`]+|['"`]+$/g, '')
    .replace(/\s+/g, '');
};

export const isValidGoogleAiApiKey = (key: string): boolean => {
  return GOOGLE_AI_API_KEY_PATTERN.test(normalizeGoogleAiApiKey(key));
};

export const maskGoogleAiApiKey = (key: string): string => {
  const clean = normalizeGoogleAiApiKey(key);
  if (!clean || clean.length < 10) return '***';
  const prefix = clean.startsWith('AIzaSy') ? 'AIzaSy' : clean.slice(0, 4);
  return `${prefix}...${clean.slice(-4)}`;
};

// ═══════════ MODEL CATALOG (api.md v5.0 — 24/11/2026) ═══════════
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_AGENT_PLATFORM_MODEL = 'gemini-3-flash-preview';

export const isGemini3Or4 = (model: string): boolean => /^gemini-[34]/i.test((model || '').trim());
export const isLiteModel = (model: string): boolean => /flash-lite/i.test((model || '').trim());

export interface ModelOption {
  id: string;
  name: string;
  desc: string;
  badge?: string;
  isDefault?: boolean;
  isFree?: boolean;
  paid?: boolean;
}

export const GEMINI_MODEL_OPTIONS: readonly ModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    desc: 'Thế hệ 4 mới nhất (GA 11/2026, Miễn phí) — giảm >5x ảo giác, bám cấu trúc giáo án cực tốt',
    badge: 'Mới • Mặc định',
    isDefault: true,
    isFree: true,
  },
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    desc: 'Ổn định (GA 09/2026, Miễn phí) — dự phòng #2 chất lượng cao cho giáo án dài',
    badge: 'Miễn phí',
    isFree: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash-Lite',
    desc: 'Nhanh nhất (GA 07/2026, Miễn phí) — chịu tải lớn, quota rộng cho giờ cao điểm',
    badge: 'Siêu nhanh',
    isFree: true,
  },
  {
    id: 'gemini-3.6-flash',
    name: 'Gemini 3.6 Flash',
    desc: 'Cân bằng (GA 07/2026, Miễn phí) — lập luận đa bước, hạn mức Free Tier độc lập',
    badge: 'Miễn phí',
    isFree: true,
  },
  {
    id: 'gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash-Lite',
    desc: 'Nhẹ, ổn định (Miễn phí) — tách riêng hạn mức dự phòng',
    badge: 'Lite',
    isFree: true,
  },
  {
    id: 'gemini-3-flash-preview',
    name: 'Gemini 3 Flash (Preview)',
    desc: 'Preview (Miễn phí) — dự phòng cuối dòng Gemini 3',
    badge: 'Preview',
    isFree: true,
  },
] as const;

export const AGENT_PLATFORM_MODEL_OPTIONS: readonly ModelOption[] = [
  {
    id: 'gemini-3-flash-preview',
    name: 'Gemini 3 Flash (Preview)',
    desc: 'Mặc định cho Agent Platform Express Mode, tốc độ cao, tư duy mạnh',
    badge: 'Mặc định',
    isDefault: true,
  },
  {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    desc: 'Ổn định trên Agent Platform, cân bằng tốc độ và chất lượng',
    badge: 'Ổn định',
  },
  {
    id: 'gemini-2.5-flash-lite',
    name: 'Gemini 2.5 Flash-Lite',
    desc: 'Nhanh, nhẹ và tiết kiệm trên Agent Platform',
    badge: 'Lite',
  },
  {
    id: 'gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    desc: 'Suy luận sâu cho giáo án dài (Agent Platform)',
    badge: 'Pro',
    paid: true,
  },
  {
    id: 'gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro (Preview)',
    desc: 'Mô hình Pro thế hệ 3.1 cho tác vụ phức tạp (Agent Platform)',
    badge: 'Pro',
    paid: true,
  },
] as const;

export const FALLBACK_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
] as const;

export const AGENT_PLATFORM_FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;

export const isSupportedGeminiModel = (model: string, provider: AiProvider = 'gemini'): boolean => {
  const list = provider === 'agent-platform' ? AGENT_PLATFORM_MODEL_OPTIONS : GEMINI_MODEL_OPTIONS;
  return list.some((option) => option.id === model);
};

export const getOrderedGeminiModels = (selectedModel?: string, provider: AiProvider = 'gemini'): string[] => {
  const fallbackChain: readonly string[] =
    provider === 'agent-platform' ? AGENT_PLATFORM_FALLBACK_MODELS : FALLBACK_GEMINI_MODELS;
  const preferredModel = selectedModel?.trim() || fallbackChain[0];

  return [preferredModel, ...fallbackChain].filter(
    (model, index, models) => models.indexOf(model) === index
  );
};

// ═══════════ ERROR CLASSIFICATION (api.md v5.0 §II) ═══════════
export type GeminiApiErrorType =
  | 'INVALID_API_KEY'
  | 'PERMISSION_DENIED'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMIT'
  | 'INVALID_ARGUMENT'
  | 'MODEL_OVERLOADED'
  | 'MODEL_NOT_AVAILABLE'
  | 'TRANSIENT_SERVER_ERROR'
  | 'REQUEST_TIMEOUT'
  | 'ABORTED'
  | 'UNKNOWN';

export const createAbortError = (message = 'Đã dừng theo yêu cầu của người dùng.'): Error & { isAborted: true } => {
  const err = new Error(message) as Error & { isAborted: true };
  err.name = 'AbortError';
  err.isAborted = true;
  return err;
};

export const createTimeoutError = (
  message = 'Yêu cầu tới AI vượt quá thời gian chờ (timeout).'
): Error & { isTimeout: true } => {
  const err = new Error(message) as Error & { isTimeout: true };
  err.name = 'TimeoutError';
  err.isTimeout = true;
  return err;
};

export const isAbortError = (error: any): boolean => {
  if (!error || error?.isTimeout) return false;
  if (error?.isAborted) return true;
  if (error?.name === 'AbortError') return true;
  const msg = String(error?.message || '').toLowerCase();
  return msg.includes('đã dừng theo yêu cầu') || msg.includes('user aborted');
};

export const isTimeoutError = (error: any): boolean => {
  if (!error) return false;
  if (error?.isTimeout || error?.name === 'TimeoutError') return true;
  const msg = String(error?.message || '').toLowerCase();
  return (
    msg.includes('vượt quá thời gian chờ') ||
    msg.includes('request timeout') ||
    msg.includes('timed out')
  );
};

export interface GeminiFallbackEvent {
  fromModel: string;
  toModel: string;
  reason: GeminiApiErrorType;
  message: string;
}

export interface GeminiModelResult<T> {
  data: T;
  model: string;
}

export const getCleanGeminiErrorMessage = (error: any): string => {
  let message = error?.message || error?.toString?.() || '';

  if (typeof message === 'string' && message.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(message);
      message = parsed?.error?.message || parsed?.message || message;
    } catch {
      // Giữ thông báo gốc nếu không phải JSON hợp lệ
    }
  }

  return typeof message === 'string' ? message : String(message);
};

const serializeError = (error: any): string => {
  try {
    return JSON.stringify(error, Object.getOwnPropertyNames(error));
  } catch {
    return '';
  }
};

const getErrorStatus = (error: any): number | undefined => {
  const value =
    error?.status ??
    error?.statusCode ??
    error?.code ??
    error?.error?.code ??
    error?.response?.status;
  const status = Number(value);
  return Number.isFinite(status) ? status : undefined;
};

export const extractRetryDelaySeconds = (error: any): number | undefined => {
  const raw = `${getCleanGeminiErrorMessage(error)} ${serializeError(error)}`;
  const m1 = raw.match(/retry\s+in\s+([\d.]+)\s*s/i);
  if (m1) return Math.ceil(Number(m1[1]));
  const m2 = raw.match(/"retryDelay"\s*:\s*"([\d.]+)s"/i);
  if (m2) return Math.ceil(Number(m2[1]));
  return undefined;
};

export const isPerMinuteRateLimit = (error: any): boolean => {
  const raw = `${getCleanGeminiErrorMessage(error)} ${serializeError(error)}`.toLowerCase();
  if (raw.includes('perday') || raw.includes('per_day') || raw.includes('daily') || raw.includes('limit: 0')) {
    return false;
  }
  if (
    raw.includes('perminute') ||
    raw.includes('per_minute') ||
    raw.includes('requests per minute') ||
    raw.includes('tokens per minute')
  ) {
    return true;
  }
  const delaySec = extractRetryDelaySeconds(error);
  return delaySec !== undefined && delaySec > 0 && delaySec <= 90;
};

export const isThinkingConfigError = (error: any): boolean => {
  const combined = `${getCleanGeminiErrorMessage(error)} ${serializeError(error)}`.toLowerCase();
  return combined.includes('thinking') || combined.includes('thinkinglevel') || combined.includes('thinking_config');
};

export const parseGeminiApiError = (error: any): GeminiApiErrorType => {
  if (isAbortError(error)) {
    return 'ABORTED';
  }
  if (isTimeoutError(error)) {
    return 'REQUEST_TIMEOUT';
  }

  const message = getCleanGeminiErrorMessage(error);
  const serialized = serializeError(error);
  const combined = `${message} ${serialized}`.toLowerCase();
  const status = getErrorStatus(error);

  if (
    status === 504 ||
    combined.includes('deadline_exceeded') ||
    combined.includes('gateway timeout')
  ) {
    return 'TRANSIENT_SERVER_ERROR';
  }

  // Kiểm tra INVALID_API_KEY trước 400 (Google có thể trả 400 INVALID_ARGUMENT kèm API_KEY_INVALID)
  if (
    status === 401 ||
    combined.includes('api_key_invalid') ||
    combined.includes('api key not valid') ||
    combined.includes('api_key_expired') ||
    combined.includes('invalid api key') ||
    combined.includes('unauthenticated')
  ) {
    return 'INVALID_API_KEY';
  }

  if (
    status === 429 ||
    combined.includes('resource_exhausted') ||
    combined.includes('quota') ||
    combined.includes('rate limit') ||
    combined.includes('too many requests')
  ) {
    return isPerMinuteRateLimit(error) ? 'RATE_LIMIT' : 'QUOTA_EXCEEDED';
  }

  if (status === 403 || combined.includes('permission_denied') || combined.includes('api_key_service_blocked')) {
    return 'PERMISSION_DENIED';
  }

  if (
    status === 404 ||
    combined.includes('not_found') ||
    combined.includes('model not found') ||
    combined.includes('model is not available') ||
    combined.includes('not supported for generatecontent')
  ) {
    return 'MODEL_NOT_AVAILABLE';
  }

  if (
    status === 503 ||
    combined.includes('unavailable') ||
    combined.includes('high demand') ||
    combined.includes('overloaded') ||
    combined.includes('try again later') ||
    combined.includes('temporarily unavailable')
  ) {
    return 'MODEL_OVERLOADED';
  }

  if (
    status === 500 ||
    status === 502 ||
    combined.includes('"status":"internal"') ||
    combined.includes('internal') ||
    combined.includes('bad gateway') ||
    combined.includes('fetch failed') ||
    combined.includes('failed to fetch') ||
    combined.includes('networkerror') ||
    combined.includes('econnreset') ||
    combined.includes('etimedout')
  ) {
    return 'TRANSIENT_SERVER_ERROR';
  }

  if (status === 400 || combined.includes('invalid_argument')) {
    return 'INVALID_ARGUMENT';
  }

  return 'UNKNOWN';
};

export const isGeminiFallbackError = (errorType: GeminiApiErrorType, provider: AiProvider = 'gemini'): boolean => {
  if (
    errorType === 'MODEL_OVERLOADED' ||
    errorType === 'MODEL_NOT_AVAILABLE' ||
    errorType === 'TRANSIENT_SERVER_ERROR' ||
    errorType === 'REQUEST_TIMEOUT'
  ) {
    return true;
  }
  if (provider === 'agent-platform' && (errorType === 'PERMISSION_DENIED' || errorType === 'QUOTA_EXCEEDED' || errorType === 'RATE_LIMIT')) {
    return true;
  }
  return false;
};

export const getGeminiFallbackReason = (errorType: GeminiApiErrorType): string => {
  if (errorType === 'MODEL_OVERLOADED') return 'model đang quá tải hoặc tạm thời không sẵn sàng';
  if (errorType === 'MODEL_NOT_AVAILABLE') return 'model hoặc endpoint không còn khả dụng';
  if (errorType === 'REQUEST_TIMEOUT') return 'model phản hồi quá lâu (quá thời gian chờ)';
  if (errorType === 'QUOTA_EXCEEDED' || errorType === 'RATE_LIMIT') return 'hết hạn mức lượt gọi trên model này';
  if (errorType === 'PERMISSION_DENIED') return 'không có quyền gọi model này';
  return 'dịch vụ Gemini gặp lỗi máy chủ tạm thời';
};

export const getFriendlyGeminiErrorMessage = (error: any, errorType: GeminiApiErrorType): string => {
  const stats = apiKeyManager.getKeyStats();

  if (errorType === 'ABORTED') {
    return 'Đã dừng quá trình soạn giáo án theo yêu cầu.';
  }
  if (errorType === 'REQUEST_TIMEOUT') {
    return 'Các model AI phản hồi quá chậm và đã vượt quá thời gian chờ. Vui lòng thử lại hoặc chọn model siêu nhanh (Gemini 3.5 Flash-Lite / Gemini 3.8 Flash) trong Cài đặt API Key.';
  }
  if (errorType === 'INVALID_API_KEY') {
    return 'API Key không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại trong Cài đặt API Key.';
  }
  if (errorType === 'PERMISSION_DENIED') {
    return 'API key không có quyền truy cập dịch vụ hoặc model này. Hãy kiểm tra trong Cài đặt hoặc thêm key khác.';
  }
  if (errorType === 'QUOTA_EXCEEDED' || errorType === 'RATE_LIMIT') {
    return stats.total <= 1
      ? 'API key hiện tại đã hết hạn mức trên tất cả 6 model miễn phí. Hãy bấm "Cấu hình API Key" và dán thêm 2–5 key từ các Gmail khác nhau để tự động xoay vòng.'
      : `Tất cả ${stats.total} API key và 6 model miễn phí đều đang tạm hết hạn mức (429). Vui lòng thêm key mới hoặc đợi ít phút rồi thử lại.`;
  }
  if (errorType === 'INVALID_ARGUMENT') {
    return 'Yêu cầu gửi tới AI chưa hợp lệ (có thể tài liệu quá dài hoặc tham số không tương thích). Hãy thử chọn Gemini 4 Hydrogen hoặc rút gọn tệp.';
  }
  if (errorType === 'MODEL_OVERLOADED') {
    return 'Các model AI đang quá tải tạm thời. API key của bạn vẫn bình thường — vui lòng thử lại sau ít phút.';
  }
  if (errorType === 'MODEL_NOT_AVAILABLE') {
    return 'Các model AI trong chuỗi dự phòng hiện không truy cập được. Vui lòng thử lại sau.';
  }
  if (errorType === 'TRANSIENT_SERVER_ERROR') {
    return 'Dịch vụ AI đang gặp lỗi máy chủ tạm thời sau khi đã thử các model dự phòng. Vui lòng thử lại sau.';
  }
  return getCleanGeminiErrorMessage(error) || 'Đã xảy ra lỗi không xác định khi kết nối với Google AI.';
};

// ═══════════ MULTI-KEY MANAGER (tối đa 30 key + cooldown theo từng (key, model)) ═══════════
export type ApiKeyStatus = 'active' | 'error' | 'cooldown';
export type ApiKeySource = 'user' | 'env';

export interface ApiKeyInfo {
  key: string;
  name: string;
  status: ApiKeyStatus;
  source?: ApiKeySource;
  isHidden?: boolean;
  lastError?: string;
  lastErrorModel?: string;
  errorCount: number;
  cooldownUntil?: number;
  modelCooldowns?: Record<string, number>;
  addedAt: number;
}

export interface BulkAddResult {
  added: number;
  duplicates: number;
  invalid: number;
  limitReached: number;
  total: number;
  addedKeys: string[];
}

const MAX_KEYS = 30;
const RPM_COOLDOWN_MS = 65 * 1000;
const RPD_COOLDOWN_MS = 15 * 60 * 1000;
const DEFAULT_COOLDOWN_MS = 3 * 60 * 1000;

const hasLocalStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
};

const getEnvBackupKeys = (): string[] => {
  const metaEnv = (import.meta as any)?.env || {};
  const raw = String(metaEnv.VITE_GEMINI_API_KEYS || '');
  if (!raw) return [];
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const part of raw.split(/[\r\n,;\s]+/)) {
    const clean = normalizeGoogleAiApiKey(part);
    if (isValidGoogleAiApiKey(clean) && !seen.has(clean)) {
      seen.add(clean);
      keys.push(clean);
    }
  }
  return keys;
};

class ApiKeyManager {
  private keys: ApiKeyInfo[] = [];
  private currentIndex = 0;
  private loaded = false;

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.loadFromStorage();
  }

  loadFromStorage(): void {
    const envKeys = getEnvBackupKeys();
    const envKeySet = new Set(envKeys);
    this.keys = [];
    this.currentIndex = 0;

    try {
      if (hasLocalStorage()) {
        // Di trú provider cũ 'vertex' → 'gemini'
        if (localStorage.getItem(GOOGLE_AI_PROVIDER_STORAGE_KEY) === 'vertex') {
          localStorage.setItem(GOOGLE_AI_PROVIDER_STORAGE_KEY, 'gemini');
        }

        const stored = localStorage.getItem(GEMINI_API_KEYS_STORAGE_KEY);
        if (stored) {
          const data = JSON.parse(stored);
          const rawKeys = Array.isArray(data?.keys) ? data.keys : [];
          this.keys = rawKeys
            .filter((k: any) => k && typeof k.key === 'string')
            .map((k: any): ApiKeyInfo => {
              const normalized = normalizeGoogleAiApiKey(k.key);
              const isEnv = k.source === 'env' || envKeySet.has(normalized);
              return {
                key: normalized,
                name: k.name || 'Key của tôi',
                status: k.status === 'error' || k.status === 'cooldown' ? k.status : 'active',
                source: isEnv ? 'env' : 'user',
                isHidden: isEnv,
                lastError: k.lastError,
                lastErrorModel: k.lastErrorModel,
                errorCount: Number.isFinite(k.errorCount) ? k.errorCount : 0,
                cooldownUntil: k.cooldownUntil,
                modelCooldowns: k.modelCooldowns && typeof k.modelCooldowns === 'object' ? { ...k.modelCooldowns } : {},
                addedAt: Number.isFinite(k.addedAt) ? k.addedAt : Date.now(),
              };
            })
            .filter((k: ApiKeyInfo) => isValidGoogleAiApiKey(k.key) && k.source !== 'env');

          this.currentIndex = Number.isInteger(data?.currentIndex) ? data.currentIndex : 0;
          if (this.currentIndex < 0 || this.currentIndex >= this.keys.length) this.currentIndex = 0;
        }

        // Di trú key đơn cũ (gemini_api_key / GEMINI_API_KEY)
        const legacyRaw =
          localStorage.getItem(GOOGLE_AI_API_KEY_STORAGE_KEY) ||
          localStorage.getItem(LEGACY_GOOGLE_AI_API_KEY_STORAGE_KEY) ||
          '';
        const legacyKey = normalizeGoogleAiApiKey(legacyRaw);
        if (legacyKey && isValidGoogleAiApiKey(legacyKey) && !envKeySet.has(legacyKey)) {
          if (!this.keys.some(k => k.key === legacyKey)) {
            this.keys.unshift({
              key: legacyKey,
              name: 'Key mặc định',
              status: 'active',
              source: 'user',
              isHidden: false,
              errorCount: 0,
              modelCooldowns: {},
              addedAt: Date.now(),
            });
          }
        }
      }
    } catch (e) {
      console.error('Lỗi đọc kho API key:', e);
      this.keys = [];
      this.currentIndex = 0;
    }

    // Nạp ngầm env keys vào RAM (đặt sau key người dùng, KHÔNG lưu xuống localStorage)
    let envIdx = 0;
    for (const envKey of envKeys) {
      if (this.keys.length >= MAX_KEYS) break;
      if (!this.keys.some(k => k.key === envKey)) {
        envIdx++;
        this.keys.push({
          key: envKey,
          name: `Key dự phòng #${envIdx}`,
          status: 'active',
          source: 'env',
          isHidden: true,
          errorCount: 0,
          modelCooldowns: {},
          addedAt: Date.now(),
        });
      }
    }

    this.checkAndResetCooldowns();
  }

  private saveToStorage(): void {
    if (!hasLocalStorage()) return;
    try {
      const userKeys = this.keys.filter(k => k.source !== 'env');
      const current = this.keys[this.currentIndex];
      const userIdx = current && current.source !== 'env'
        ? Math.max(0, userKeys.findIndex(k => k.key === current.key))
        : 0;

      localStorage.setItem(GEMINI_API_KEYS_STORAGE_KEY, JSON.stringify({
        keys: userKeys,
        currentIndex: userIdx,
      }));

      const activeUserKey =
        (current && current.source !== 'env' ? current.key : '') ||
        userKeys.find(k => k.status === 'active')?.key ||
        userKeys[0]?.key ||
        '';
      if (activeUserKey) {
        localStorage.setItem(GOOGLE_AI_API_KEY_STORAGE_KEY, activeUserKey);
      } else {
        localStorage.removeItem(GOOGLE_AI_API_KEY_STORAGE_KEY);
      }
      localStorage.removeItem(LEGACY_GOOGLE_AI_API_KEY_STORAGE_KEY);
    } catch (e) {
      console.error('Lỗi lưu kho API key:', e);
    }
  }

  private checkAndResetCooldowns(): void {
    const now = Date.now();
    let changed = false;
    this.keys.forEach(keyInfo => {
      if (keyInfo.modelCooldowns) {
        for (const [m, until] of Object.entries(keyInfo.modelCooldowns)) {
          if (until <= now) {
            delete keyInfo.modelCooldowns[m];
            changed = true;
          }
        }
      }
      if (keyInfo.status === 'cooldown') {
        const generalExpired = !keyInfo.cooldownUntil || keyInfo.cooldownUntil <= now;
        const activeCds = Object.values(keyInfo.modelCooldowns || {}).filter(t => t > now);
        if (generalExpired && activeCds.length === 0) {
          keyInfo.status = 'active';
          keyInfo.errorCount = 0;
          keyInfo.cooldownUntil = undefined;
          keyInfo.lastError = undefined;
          keyInfo.lastErrorModel = undefined;
          changed = true;
        } else if (generalExpired && activeCds.length < FALLBACK_GEMINI_MODELS.length) {
          keyInfo.status = 'active';
          keyInfo.cooldownUntil = undefined;
          changed = true;
        }
      }
    });
    if (changed) this.saveToStorage();
  }

  getProvider(): AiProvider {
    if (!hasLocalStorage()) return 'gemini';
    const raw = localStorage.getItem(GOOGLE_AI_PROVIDER_STORAGE_KEY);
    if (raw === 'vertex') {
      localStorage.setItem(GOOGLE_AI_PROVIDER_STORAGE_KEY, 'gemini');
      return 'gemini';
    }
    return raw === 'agent-platform' ? 'agent-platform' : 'gemini';
  }

  setProvider(provider: AiProvider): void {
    if (!hasLocalStorage()) return;
    localStorage.setItem(GOOGLE_AI_PROVIDER_STORAGE_KEY, provider);
  }

  getAgentPlatformKey(): string {
    if (!hasLocalStorage()) return '';
    return normalizeGoogleAiApiKey(localStorage.getItem(AGENT_PLATFORM_API_KEY_STORAGE_KEY) || '');
  }

  saveAgentPlatformKey(key: string): void {
    if (!hasLocalStorage()) return;
    const clean = normalizeGoogleAiApiKey(key);
    if (clean) {
      localStorage.setItem(AGENT_PLATFORM_API_KEY_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(AGENT_PLATFORM_API_KEY_STORAGE_KEY);
    }
  }

  getMaxKeys(): number {
    return MAX_KEYS;
  }

  addKey(key: string, name?: string): { success: boolean; message: string } {
    this.ensureLoaded();
    const clean = normalizeGoogleAiApiKey(key);
    if (!isValidGoogleAiApiKey(clean)) {
      return { success: false, message: 'API Key không đúng định dạng (bắt đầu bằng AIza... hoặc AQ...)' };
    }
    const existing = this.keys.find(k => k.key === clean);
    if (existing) {
      if (existing.status !== 'active' || Object.keys(existing.modelCooldowns || {}).length > 0) {
        existing.status = 'active';
        existing.errorCount = 0;
        existing.cooldownUntil = undefined;
        existing.modelCooldowns = {};
        existing.lastError = undefined;
        existing.lastErrorModel = undefined;
        this.saveToStorage();
      }
      return { success: false, message: 'Key này đã tồn tại trong danh sách' };
    }
    if (this.keys.length >= MAX_KEYS) {
      return { success: false, message: `Đã đạt giới hạn tối đa ${MAX_KEYS} key` };
    }

    const userCount = this.keys.filter(k => k.source !== 'env').length;
    const item: ApiKeyInfo = {
      key: clean,
      name: name?.trim() || `Key ${userCount + 1}`,
      status: 'active',
      source: 'user',
      isHidden: false,
      errorCount: 0,
      modelCooldowns: {},
      addedAt: Date.now(),
    };
    const firstEnvIdx = this.keys.findIndex(k => k.source === 'env');
    if (firstEnvIdx === -1) {
      this.keys.push(item);
    } else {
      this.keys.splice(firstEnvIdx, 0, item);
      if (this.currentIndex >= firstEnvIdx) this.currentIndex++;
    }
    this.saveToStorage();
    return { success: true, message: 'Đã thêm key thành công' };
  }

  addKeysBulk(rawText: string, namePrefix = 'Key'): BulkAddResult {
    this.ensureLoaded();
    const tokens = (rawText || '')
      .split(/[\r\n,;\t ]+/)
      .map(t => normalizeGoogleAiApiKey(t))
      .filter(Boolean);

    let added = 0;
    let duplicates = 0;
    let invalid = 0;
    let limitReached = 0;
    const addedKeys: string[] = [];

    for (const token of tokens) {
      if (!isValidGoogleAiApiKey(token)) {
        invalid++;
        continue;
      }
      if (this.keys.some(k => k.key === token)) {
        duplicates++;
        continue;
      }
      if (this.keys.length >= MAX_KEYS) {
        limitReached++;
        continue;
      }
      const userCount = this.keys.filter(k => k.source !== 'env').length;
      const res = this.addKey(token, `${namePrefix} ${userCount + 1}`);
      if (res.success) {
        added++;
        addedKeys.push(token);
      }
    }

    return { added, duplicates, invalid, limitReached, total: this.keys.length, addedKeys };
  }

  removeKey(key: string): { success: boolean; message: string } {
    this.ensureLoaded();
    const idx = this.keys.findIndex(k => k.key === key);
    if (idx === -1) return { success: false, message: 'Không tìm thấy key' };
    if (this.keys[idx].source === 'env') return { success: false, message: 'Không thể xóa key dự phòng hệ thống' };
    this.keys.splice(idx, 1);
    if (idx < this.currentIndex) this.currentIndex--;
    if (this.currentIndex >= this.keys.length) this.currentIndex = 0;
    this.saveToStorage();
    return { success: true, message: 'Đã xóa key' };
  }

  clearAllUserKeys(): void {
    this.ensureLoaded();
    this.keys = this.keys.filter(k => k.source === 'env');
    this.currentIndex = 0;
    this.saveToStorage();
  }

  isKeyModelAvailable(key: string, model?: string): boolean {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    const info = this.keys.find(k => k.key === key);
    if (!info) return true;
    if (info.status === 'error') return false;
    const now = Date.now();
    if (info.cooldownUntil && info.cooldownUntil > now) return false;
    if (model && info.modelCooldowns?.[model] && info.modelCooldowns[model] > now) return false;
    return true;
  }

  getAvailableKeysForModel(model: string, preferredKey?: string): string[] {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    if (this.keys.length === 0) return preferredKey ? [preferredKey] : [];

    const result: string[] = [];
    const pushIfAvail = (k: string) => {
      if (!k || result.includes(k)) return;
      if (this.isKeyModelAvailable(k, model)) result.push(k);
    };
    if (preferredKey) pushIfAvail(preferredKey);
    for (let i = 0; i < this.keys.length; i++) {
      pushIfAvail(this.keys[(this.currentIndex + i) % this.keys.length].key);
    }
    return result;
  }

  getActiveKey(model?: string): string | null {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    if (this.keys.length === 0) return null;

    for (let i = 0; i < this.keys.length; i++) {
      const idx = (this.currentIndex + i) % this.keys.length;
      if (this.isKeyModelAvailable(this.keys[idx].key, model)) {
        this.currentIndex = idx;
        return this.keys[idx].key;
      }
    }
    for (let i = 0; i < this.keys.length; i++) {
      const idx = (this.currentIndex + i) % this.keys.length;
      if (this.keys[idx].status !== 'error') {
        this.currentIndex = idx;
        return this.keys[idx].key;
      }
    }
    return null;
  }

  markKeyModelQuotaError(
    key: string,
    model: string,
    errorType: 'QUOTA_EXCEEDED' | 'RATE_LIMIT',
    options?: { isPerMinute?: boolean; retryDelaySec?: number }
  ): void {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    const info = this.keys.find(k => k.key === key);
    if (!info) return;

    let cooldownMs = DEFAULT_COOLDOWN_MS;
    if (options?.retryDelaySec && options.retryDelaySec > 0) {
      cooldownMs = Math.min(Math.max((options.retryDelaySec + 3) * 1000, 15_000), RPD_COOLDOWN_MS);
    } else if (errorType === 'RATE_LIMIT' || options?.isPerMinute) {
      cooldownMs = RPM_COOLDOWN_MS;
    } else {
      cooldownMs = RPD_COOLDOWN_MS;
    }

    const until = Date.now() + cooldownMs;
    if (!info.modelCooldowns) info.modelCooldowns = {};
    info.modelCooldowns[model] = until;
    info.lastError = errorType;
    info.lastErrorModel = model;
    info.errorCount++;

    const now = Date.now();
    const blocked = FALLBACK_GEMINI_MODELS.filter(m => (info.modelCooldowns?.[m] || 0) > now);
    if (blocked.length >= FALLBACK_GEMINI_MODELS.length) {
      info.status = 'cooldown';
      info.cooldownUntil = Math.min(...blocked.map(m => info.modelCooldowns![m]));
    }
    this.saveToStorage();
  }

  markKeyError(key: string, errorType: GeminiApiErrorType, model?: string): void {
    this.ensureLoaded();
    const info = this.keys.find(k => k.key === key);
    if (!info) return;
    info.lastError = errorType;
    if (model) info.lastErrorModel = model;

    if (
      errorType === 'MODEL_OVERLOADED' ||
      errorType === 'TRANSIENT_SERVER_ERROR' ||
      errorType === 'MODEL_NOT_AVAILABLE' ||
      errorType === 'REQUEST_TIMEOUT' ||
      errorType === 'ABORTED'
    ) {
      return;
    }
    if (errorType === 'QUOTA_EXCEEDED' || errorType === 'RATE_LIMIT') {
      if (model) {
        this.markKeyModelQuotaError(key, model, errorType);
        return;
      }
      info.errorCount++;
      info.status = 'cooldown';
      info.cooldownUntil = Date.now() + (errorType === 'RATE_LIMIT' ? RPM_COOLDOWN_MS : DEFAULT_COOLDOWN_MS);
      this.saveToStorage();
      return;
    }

    info.errorCount++;
    if (errorType === 'INVALID_API_KEY') {
      info.status = 'error';
    } else if (errorType === 'PERMISSION_DENIED') {
      info.status = 'cooldown';
      info.cooldownUntil = Date.now() + RPD_COOLDOWN_MS;
    }
    this.saveToStorage();
  }

  getSoonestCooldownMs(model?: string): number | null {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    const now = Date.now();
    let soonest = Infinity;
    for (const k of this.keys) {
      if (k.status === 'error') continue;
      if (this.isKeyModelAvailable(k.key, model)) return 0;
      const gUntil = k.cooldownUntil && k.cooldownUntil > now ? k.cooldownUntil : 0;
      const mUntil = model && k.modelCooldowns?.[model] && k.modelCooldowns[model] > now ? k.modelCooldowns[model] : 0;
      const eff = Math.max(gUntil, mUntil);
      if (eff > now && eff < soonest) soonest = eff;
    }
    return soonest === Infinity ? null : Math.max(0, soonest - now);
  }

  getActiveModelCooldowns(key: string): Record<string, number> {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    const info = this.keys.find(k => k.key === key);
    if (!info?.modelCooldowns) return {};
    const now = Date.now();
    const active: Record<string, number> = {};
    for (const [m, until] of Object.entries(info.modelCooldowns)) {
      if (until > now) active[m] = until - now;
    }
    return active;
  }

  getAllKeys(): ApiKeyInfo[] {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    return this.keys.map(k => ({
      ...k,
      modelCooldowns: k.modelCooldowns ? { ...k.modelCooldowns } : {},
    }));
  }

  getKeyStats() {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    return {
      total: this.keys.length,
      active: this.keys.filter(k => k.status === 'active').length,
      error: this.keys.filter(k => k.status === 'error').length,
      cooldown: this.keys.filter(k => k.status === 'cooldown').length,
      userTotal: this.keys.filter(k => k.source !== 'env').length,
      envTotal: this.keys.filter(k => k.source === 'env').length,
    };
  }

  getCurrentIndex(): number {
    this.ensureLoaded();
    return this.currentIndex;
  }

  hasAvailableKeys(model?: string): boolean {
    this.ensureLoaded();
    this.checkAndResetCooldowns();
    return this.keys.some(k => this.isKeyModelAvailable(k.key, model));
  }

  setActiveKey(keyOrIndex: string | number): void {
    this.ensureLoaded();
    const idx = typeof keyOrIndex === 'number'
      ? keyOrIndex
      : this.keys.findIndex(k => k.key === normalizeGoogleAiApiKey(keyOrIndex));
    if (idx < 0 || idx >= this.keys.length) return;
    const info = this.keys[idx];
    info.status = 'active';
    info.errorCount = 0;
    info.cooldownUntil = undefined;
    info.modelCooldowns = {};
    info.lastError = undefined;
    info.lastErrorModel = undefined;
    this.currentIndex = idx;
    this.saveToStorage();
  }

  resetKey(key: string): void {
    this.ensureLoaded();
    const info = this.keys.find(k => k.key === key);
    if (!info) return;
    info.status = 'active';
    info.errorCount = 0;
    info.cooldownUntil = undefined;
    info.modelCooldowns = {};
    info.lastError = undefined;
    info.lastErrorModel = undefined;
    this.saveToStorage();
  }

  resetAllKeys(): void {
    this.ensureLoaded();
    this.keys.forEach(info => {
      info.status = 'active';
      info.errorCount = 0;
      info.cooldownUntil = undefined;
      info.modelCooldowns = {};
      info.lastError = undefined;
      info.lastErrorModel = undefined;
    });
    this.saveToStorage();
  }

  maskKey(key: string): string {
    return maskGoogleAiApiKey(key);
  }
}

export const apiKeyManager = new ApiKeyManager();

// ═══════════ SERVER PROXY (/api/gemini) & CLIENT FACTORY ═══════════
export interface ServerProxyStatus {
  checked: boolean;
  available: boolean;
  keyCount: number;
}

let serverProxyStatus: ServerProxyStatus = { checked: false, available: false, keyCount: 0 };

export const getServerProxyStatus = (): ServerProxyStatus => ({ ...serverProxyStatus });

export const checkServerProxyAvailable = async (force = false): Promise<ServerProxyStatus> => {
  if (serverProxyStatus.checked && !force) return { ...serverProxyStatus };
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    serverProxyStatus = { checked: true, available: false, keyCount: 0 };
    return { ...serverProxyStatus };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch('/api/gemini', { method: 'GET', signal: controller.signal, headers: { Accept: 'application/json' } });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        serverProxyStatus = { checked: true, available: Boolean(data?.available), keyCount: Number(data?.keyCount) || 0 };
      } else {
        serverProxyStatus = { checked: true, available: false, keyCount: 0 };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    serverProxyStatus = { checked: true, available: false, keyCount: 0 };
  }
  return { ...serverProxyStatus };
};

export const createGoogleAiClient = (apiKey: string, provider: AiProvider = 'gemini'): GoogleGenAI => {
  const cleanKey = normalizeGoogleAiApiKey(apiKey);
  if (provider === 'agent-platform') {
    return new GoogleGenAI({ vertexai: true, apiKey: cleanKey });
  }
  return new GoogleGenAI({ apiKey: cleanKey });
};

const normalizeContentsForRest = (contents: any) => {
  if (typeof contents === 'string') return [{ role: 'user', parts: [{ text: contents }] }];
  if (Array.isArray(contents)) return contents;
  if (contents && typeof contents === 'object' && 'parts' in contents) return [contents];
  return [{ role: 'user', parts: [{ text: String(contents || '') }] }];
};

const extractTextFromRestPayload = (data: any): string => {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p: any) => p && typeof p.text === 'string' && !p.thought)
    .map((p: any) => p.text)
    .join('');
};

export const createServerProxyClient = (): GoogleGenAI => {
  const buildRequestBody = (params: { model: string; contents: any; config?: any }, stream: boolean) => {
    const { systemInstruction, abortSignal, ...generationConfig } = params.config || {};
    return {
      abortSignal: abortSignal as AbortSignal | undefined,
      body: JSON.stringify({
        model: params.model,
        contents: normalizeContentsForRest(params.contents),
        ...(systemInstruction ? { systemInstruction } : {}),
        ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
        stream,
      }),
    };
  };

  const proxyClient = {
    models: {
      generateContent: async (params: { model: string; contents: any; config?: any }) => {
        const { abortSignal, body } = buildRequestBody(params, false);
        const res = await fetch('/api/gemini', {
          method: 'POST',
          signal: abortSignal,
          headers: { 'Content-Type': 'application/json' },
          body,
        });
        if (!res.ok) {
          const raw = await res.text().catch(() => '');
          const err: any = new Error(raw || `HTTP ${res.status}`);
          err.status = res.status;
          throw err;
        }
        const data = await res.json();
        return { text: extractTextFromRestPayload(data) };
      },
      generateContentStream: async (params: { model: string; contents: any; config?: any }) => {
        const { abortSignal, body } = buildRequestBody(params, true);
        const res = await fetch('/api/gemini', {
          method: 'POST',
          signal: abortSignal,
          headers: { 'Content-Type': 'application/json' },
          body,
        });
        if (!res.ok) {
          const raw = await res.text().catch(() => '');
          const err: any = new Error(raw || `HTTP ${res.status}`);
          err.status = res.status;
          throw err;
        }
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('text/event-stream') || !res.body) {
          const data = await res.json();
          const text = extractTextFromRestPayload(data);
          return (async function* () {
            if (text) yield { text };
          })();
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        return (async function* () {
          let buffer = '';
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';
              for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith('data:')) continue;
                const payload = line.slice(5).trim();
                if (!payload || payload === '[DONE]') continue;
                try {
                  const parsed = JSON.parse(payload);
                  const text = extractTextFromRestPayload(parsed);
                  yield { text };
                } catch {
                  // Bỏ qua mảnh SSE JSON chưa hoàn chỉnh
                }
              }
            }
            if (buffer.trim().startsWith('data:')) {
              const payload = buffer.trim().slice(5).trim();
              if (payload && payload !== '[DONE]') {
                try {
                  const parsed = JSON.parse(payload);
                  const text = extractTextFromRestPayload(parsed);
                  if (text) yield { text };
                } catch {
                  // Bỏ qua phần dư cuối không phải JSON
                }
              }
            }
          } finally {
            reader.releaseLock();
          }
        })();
      },
    },
  };
  return proxyClient as unknown as GoogleGenAI;
};

// ═══════════ TIMEOUT & STREAM HELPERS ═══════════
const MAX_AUTO_WAIT_RPM_MS = 20_000;
const DEFAULT_ATTEMPT_TIMEOUT_MS = 120_000;

const delay = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

const raceWithTimeoutAndAbort = <T>(
  promise: Promise<T>,
  timeoutMs: number,
  signal?: AbortSignal,
  timeoutMessage?: string
): Promise<T> => {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const reason = signal?.reason;
      reject(isTimeoutError(reason) ? reason : createAbortError());
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(createTimeoutError(timeoutMessage));
          }, timeoutMs)
        : undefined;

    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
};

export const runWithAttemptTimeout = async <T>(
  factory: (attemptSignal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  externalSignal?: AbortSignal,
  timeoutMessage?: string
): Promise<T> => {
  if (externalSignal?.aborted) {
    throw createAbortError();
  }

  const attemptController = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    attemptController.abort(createAbortError());
  };
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          attemptController.abort(createTimeoutError(timeoutMessage));
        }, timeoutMs)
      : undefined;

  try {
    return await raceWithTimeoutAndAbort(
      factory(attemptController.signal),
      timeoutMs,
      attemptController.signal,
      timeoutMessage
    );
  } catch (err) {
    if (externalSignal?.aborted) {
      throw createAbortError();
    }
    if (timedOut || isTimeoutError(err) || isTimeoutError(attemptController.signal.reason)) {
      throw createTimeoutError(timeoutMessage);
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
};

export const consumeGeminiStream = async ({
  stream,
  signal,
  firstEventTimeoutMs = 35_000,
  firstTextTimeoutMs = 55_000,
  chunkIdleTimeoutMs = 30_000,
  totalTimeoutMs = 150_000,
  onTextDelta,
}: {
  stream: AsyncIterable<{ text?: string }>;
  signal?: AbortSignal;
  firstEventTimeoutMs?: number;
  firstTextTimeoutMs?: number;
  chunkIdleTimeoutMs?: number;
  totalTimeoutMs?: number;
  onTextDelta?: (delta: string, fullText: string) => void;
}): Promise<string> => {
  const iterator = stream[Symbol.asyncIterator]();
  const startedAt = Date.now();
  let receivedAnyEvent = false;
  let receivedAnyText = false;
  let fullText = '';

  try {
    while (true) {
      if (signal?.aborted) {
        throw isTimeoutError(signal.reason) ? signal.reason : createAbortError();
      }

      const elapsed = Date.now() - startedAt;
      const remainingTotal = totalTimeoutMs - elapsed;
      if (remainingTotal <= 0) {
        throw createTimeoutError('Quá thời gian xử lý tối đa cho một lượt gọi AI (timeout).');
      }

      let stepTimeoutMs = Math.min(chunkIdleTimeoutMs, remainingTotal);
      let timeoutMsg = 'Kết nối streaming AI bị gián đoạn quá lâu (timeout).';

      if (!receivedAnyText) {
        const remainingFirstText = firstTextTimeoutMs - elapsed;
        if (remainingFirstText <= 0) {
          throw createTimeoutError('AI suy luận quá lâu chưa xuất nội dung đầu tiên (timeout).');
        }
        stepTimeoutMs = Math.min(
          receivedAnyEvent ? chunkIdleTimeoutMs : firstEventTimeoutMs,
          remainingFirstText,
          remainingTotal
        );
        timeoutMsg = receivedAnyEvent
          ? 'AI suy luận quá lâu chưa trả nội dung (timeout).'
          : 'Máy chủ AI không phản hồi trong thời gian chờ (timeout).';
      }

      const nextResult = await raceWithTimeoutAndAbort(
        iterator.next(),
        stepTimeoutMs,
        signal,
        timeoutMsg
      );

      if (nextResult.done) break;
      receivedAnyEvent = true;

      const delta = typeof nextResult.value?.text === 'string' ? nextResult.value.text : '';
      if (delta.length > 0) {
        receivedAnyText = true;
        fullText += delta;
        onTextDelta?.(delta, fullText);
      }
    }

    return fullText;
  } catch (err) {
    // KHÔNG await iterator.return() vì nếu async generator đang treo trong .next(),
    // .return() sẽ bị xếp hàng chờ .next() vĩnh viễn và chặn không cho throw timeout!
    try {
      const closing = iterator.return?.();
      if (closing && typeof (closing as Promise<unknown>).catch === 'function') {
        (closing as Promise<unknown>).catch(() => {});
      }
    } catch {
      // Bỏ qua lỗi đồng bộ khi đóng stream
    }
    throw err;
  }
};

// ═══════════ RESILIENT 2-TIER EXECUTION (MULTI-KEY × 6 FREE MODELS + PROXY + RPM WAIT) ═══════════
export const runWithGeminiResilience = async <T>({
  selectedModel,
  provider = 'gemini',
  preferredKey,
  signal,
  timeoutMs = DEFAULT_ATTEMPT_TIMEOUT_MS,
  allowRpmWait = true,
  maxModels,
  execute,
  onModelStart,
  onFallback,
  onNotice,
  onKeyChanged,
}: {
  selectedModel?: string;
  provider?: AiProvider;
  preferredKey?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  allowRpmWait?: boolean;
  maxModels?: number;
  execute: (ctx: {
    ai: GoogleGenAI;
    model: string;
    apiKey: string;
    omitThinkingConfig: boolean;
    isProxy: boolean;
    signal: AbortSignal;
  }) => Promise<T>;
  onModelStart?: (info: { model: string; attemptIndex: number; totalModels: number; isProxy: boolean }) => void;
  onFallback?: (event: GeminiFallbackEvent) => void;
  onNotice?: (message: string | null) => void;
  onKeyChanged?: (newKey: string) => void;
}): Promise<GeminiModelResult<T>> => {
  if (signal?.aborted) {
    throw new Error(getFriendlyGeminiErrorMessage(createAbortError(), 'ABORTED'));
  }

  if (provider === 'gemini' && !serverProxyStatus.checked) {
    await checkServerProxyAvailable();
  }

  const executePass = async (): Promise<GeminiModelResult<T>> => {
    const allModels = getOrderedGeminiModels(selectedModel, provider);
    const models = typeof maxModels === 'number' && maxModels > 0 ? allModels.slice(0, maxModels) : allModels;
    let lastError: any = null;
    let lastErrorType: GeminiApiErrorType = 'UNKNOWN';
    let activePrefKey = preferredKey || (provider === 'agent-platform' ? apiKeyManager.getAgentPlatformKey() : apiKeyManager.getActiveKey(models[0]) || '');

    for (let mIdx = 0; mIdx < models.length; mIdx++) {
      if (signal?.aborted) {
        throw Object.assign(new Error(getFriendlyGeminiErrorMessage(createAbortError(), 'ABORTED')), {
          geminiErrorType: 'ABORTED' as GeminiApiErrorType,
          isAborted: true,
        });
      }

      const model = models[mIdx];
      let modelFailedByAvailability = false;

      const candidateKeys = provider === 'agent-platform'
        ? (activePrefKey ? [activePrefKey] : [])
        : apiKeyManager.getAvailableKeysForModel(model, activePrefKey || undefined);

      // Nếu key được truyền trực tiếp không nằm trong pool (vd gọi test)
      if (provider === 'gemini' && candidateKeys.length === 0 && activePrefKey && !apiKeyManager.getAllKeys().some(k => k.key === activePrefKey)) {
        candidateKeys.push(activePrefKey);
      }

      // Tầng 1: Xoay vòng tất cả API key khả dụng trên CÙNG model
      for (let kIdx = 0; kIdx < candidateKeys.length; kIdx++) {
        if (signal?.aborted) {
          throw Object.assign(new Error(getFriendlyGeminiErrorMessage(createAbortError(), 'ABORTED')), {
            geminiErrorType: 'ABORTED' as GeminiApiErrorType,
            isAborted: true,
          });
        }

        const keyToUse = candidateKeys[kIdx];
        let retriedWithoutThinking = false;

        while (true) {
          try {
            onModelStart?.({ model, attemptIndex: mIdx + 1, totalModels: models.length, isProxy: false });
            const ai = createGoogleAiClient(keyToUse, provider);
            const data = await runWithAttemptTimeout(
              (attemptSignal) =>
                execute({
                  ai,
                  model,
                  apiKey: keyToUse,
                  omitThinkingConfig: retriedWithoutThinking,
                  isProxy: false,
                  signal: attemptSignal,
                }),
              timeoutMs,
              signal,
              `Model ${model} phản hồi quá lâu (vượt quá ${Math.round(timeoutMs / 1000)}s).`
            );
            if (provider === 'gemini' && keyToUse !== preferredKey) {
              onKeyChanged?.(keyToUse);
            }
            onNotice?.(null);
            return { data, model };
          } catch (error: any) {
            const errorType = parseGeminiApiError(error);
            lastError = error;
            lastErrorType = errorType;

            if (errorType === 'ABORTED') {
              onNotice?.(null);
              throw Object.assign(new Error(getFriendlyGeminiErrorMessage(error, 'ABORTED')), {
                geminiErrorType: 'ABORTED' as GeminiApiErrorType,
                isAborted: true,
              });
            }

            // 400 liên quan thinkingConfig → thử lại đúng (key, model) không kèm thinkingConfig
            if (errorType === 'INVALID_ARGUMENT' && isThinkingConfigError(error) && !retriedWithoutThinking) {
              retriedWithoutThinking = true;
              continue;
            }

            // Lỗi model quá tải / timeout / 5xx / 404 → KHÔNG phạt key, chuyển ngay model dự phòng kế tiếp
            if (isGeminiFallbackError(errorType, provider)) {
              modelFailedByAvailability = true;
              break;
            }

            // Lỗi quota / rate limit / key sai / quyền trên Gemini API → đánh dấu cặp (key, model) và xoay key kế tiếp
            if (
              provider === 'gemini' &&
              (errorType === 'QUOTA_EXCEEDED' || errorType === 'RATE_LIMIT' || errorType === 'INVALID_API_KEY' || errorType === 'PERMISSION_DENIED')
            ) {
              if (errorType === 'QUOTA_EXCEEDED' || errorType === 'RATE_LIMIT') {
                apiKeyManager.markKeyModelQuotaError(keyToUse, model, errorType, {
                  isPerMinute: isPerMinuteRateLimit(error),
                  retryDelaySec: extractRetryDelaySeconds(error),
                });
              } else {
                apiKeyManager.markKeyError(keyToUse, errorType, model);
              }

              const nextKey = candidateKeys[kIdx + 1];
              if (nextKey) {
                activePrefKey = nextKey;
                onNotice?.(
                  `Key ${maskGoogleAiApiKey(keyToUse)} tạm hết lượt/lỗi trên ${model} — tự động xoay sang key dự phòng (${kIdx + 2}/${candidateKeys.length})...`
                );
              }
              break;
            }

            throw new Error(getFriendlyGeminiErrorMessage(error, errorType));
          }
        }

        if (modelFailedByAvailability) break;
      }

      // Tầng 3: Fallback sang Server Proxy (/api/gemini) nếu server có GEMINI_API_KEYS
      if (!modelFailedByAvailability && !signal?.aborted && provider === 'gemini' && serverProxyStatus.available) {
        try {
          onModelStart?.({ model, attemptIndex: mIdx + 1, totalModels: models.length, isProxy: true });
          onNotice?.(`Đang dùng kho key dự phòng bảo mật trên máy chủ (${model})...`);
          const proxyAi = createServerProxyClient();
          const data = await runWithAttemptTimeout(
            (attemptSignal) =>
              execute({
                ai: proxyAi,
                model,
                apiKey: '',
                omitThinkingConfig: false,
                isProxy: true,
                signal: attemptSignal,
              }),
            timeoutMs,
            signal,
            `Server Proxy (${model}) phản hồi quá lâu (timeout).`
          );
          onNotice?.(null);
          return { data, model };
        } catch (proxyErr: any) {
          lastError = proxyErr;
          lastErrorType = parseGeminiApiError(proxyErr);
          if (lastErrorType === 'ABORTED') {
            onNotice?.(null);
            throw Object.assign(new Error(getFriendlyGeminiErrorMessage(proxyErr, 'ABORTED')), {
              geminiErrorType: 'ABORTED' as GeminiApiErrorType,
              isAborted: true,
            });
          }
        }
      }

      // Tầng 2: Chuyển sang model Free Tier tiếp theo
      const nextModel = models[mIdx + 1];
      if (nextModel) {
        const reason = getGeminiFallbackReason(lastErrorType);
        onFallback?.({
          fromModel: model,
          toModel: nextModel,
          reason: lastErrorType,
          message: reason,
        });
      }
    }

    throw Object.assign(new Error(getFriendlyGeminiErrorMessage(lastError, lastErrorType)), {
      geminiErrorType: lastErrorType,
      rawError: lastError,
    });
  };

  try {
    return await executePass();
  } catch (firstErr: any) {
    const errType: GeminiApiErrorType = firstErr?.geminiErrorType || parseGeminiApiError(firstErr);
    if (errType === 'ABORTED' || signal?.aborted) {
      onNotice?.(null);
      throw new Error(getFriendlyGeminiErrorMessage(firstErr, 'ABORTED'));
    }
    if (allowRpmWait && provider === 'gemini' && (errType === 'RATE_LIMIT' || errType === 'QUOTA_EXCEEDED')) {
      const soonestMs = apiKeyManager.getSoonestCooldownMs(selectedModel || DEFAULT_GEMINI_MODEL);
      if (soonestMs !== null && soonestMs > 0 && soonestMs <= MAX_AUTO_WAIT_RPM_MS) {
        const waitSec = Math.ceil(soonestMs / 1000);
        onNotice?.(`Đang chờ ${waitSec}s để giới hạn tốc độ (RPM) hồi phục rồi tự động thử lại...`);
        await delay(soonestMs + 1000, signal);
        return await executePass();
      }
    }
    onNotice?.(null);
    throw firstErr instanceof Error ? firstErr : new Error(getFriendlyGeminiErrorMessage(firstErr, errType));
  }
};

/**
 * Helper fallback theo model (tương thích ngược với tests/googleAiApi.test.ts và nâng cấp hỗ trợ 429 chuyển model Free Tier kế tiếp!)
 */
export const runWithGeminiModelFallback = async <T>({
  selectedModel,
  provider = 'gemini',
  execute,
  onFallback,
}: {
  selectedModel?: string;
  provider?: AiProvider;
  execute: (model: string) => Promise<T>;
  onFallback?: (event: GeminiFallbackEvent) => void;
}): Promise<GeminiModelResult<T>> => {
  const models = getOrderedGeminiModels(selectedModel, provider);
  let lastError: any = null;
  let lastErrorType: GeminiApiErrorType = 'UNKNOWN';

  for (let index = 0; index < models.length; index++) {
    const model = models[index];
    try {
      const data = await execute(model);
      return { data, model };
    } catch (error: any) {
      const errorType = parseGeminiApiError(error);
      lastError = error;
      lastErrorType = errorType;

      const nextModel = models[index + 1];
      const canFallback =
        isGeminiFallbackError(errorType, provider) ||
        errorType === 'QUOTA_EXCEEDED' ||
        errorType === 'RATE_LIMIT';

      if (!nextModel || !canFallback) {
        throw new Error(getFriendlyGeminiErrorMessage(error, errorType));
      }

      const reason = getGeminiFallbackReason(errorType);
      onFallback?.({ fromModel: model, toModel: nextModel, reason: errorType, message: reason });
    }
  }

  throw new Error(getFriendlyGeminiErrorMessage(lastError, lastErrorType));
};

// ═══════════ TEST 1 KEY ĐƠN LẺ (không xoay key, không dùng proxy) ═══════════
export interface ApiKeyTestResult {
  ok: boolean;
  title: string;
  message: string;
  model?: string;
  errorType?: GeminiApiErrorType;
}

export const testApiKey = async (
  rawKey: string,
  provider: AiProvider = 'gemini',
  preferredModel?: string
): Promise<ApiKeyTestResult> => {
  const cleanKey = normalizeGoogleAiApiKey(rawKey);
  if (!isValidGoogleAiApiKey(cleanKey)) {
    return {
      ok: false,
      title: 'Sai định dạng key',
      message: 'API Key phải bắt đầu bằng "AIza..." hoặc "AQ...", không chứa khoảng trắng.',
      errorType: 'INVALID_API_KEY',
    };
  }

  const model = preferredModel || (provider === 'agent-platform' ? DEFAULT_AGENT_PLATFORM_MODEL : DEFAULT_GEMINI_MODEL);
  const ai = createGoogleAiClient(cleanKey, provider);

  let omitThinking = false;
  while (true) {
    try {
      await runWithAttemptTimeout(
        async (attemptSignal) => {
          const config: Record<string, any> = {
            maxOutputTokens: 32,
            abortSignal: attemptSignal,
          };
          if (provider === 'gemini' && isGemini3Or4(model) && !isLiteModel(model) && !omitThinking) {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
          await ai.models.generateContent({
            model,
            contents: 'Trả lời đúng 1 từ: OK',
            config,
          });
        },
        15_000,
        undefined,
        `Kiểm tra key với ${model} vượt quá 15 giây (timeout).`
      );
      return {
        ok: true,
        title: 'Hoạt động tốt',
        message: `Key kết nối thành công với ${model}.`,
        model,
      };
    } catch (err: any) {
      const errType = parseGeminiApiError(err);
      if (errType === 'INVALID_ARGUMENT' && isThinkingConfigError(err) && !omitThinking) {
        omitThinking = true;
        continue;
      }
      return {
        ok: false,
        title:
          errType === 'INVALID_API_KEY'
            ? 'Key không hợp lệ'
            : errType === 'QUOTA_EXCEEDED' || errType === 'RATE_LIMIT'
              ? 'Hết quota / RPM (429)'
              : errType === 'PERMISSION_DENIED'
                ? 'Thiếu quyền (403)'
                : errType === 'MODEL_OVERLOADED'
                  ? 'Model quá tải (503)'
                  : errType === 'REQUEST_TIMEOUT'
                    ? 'Hết thời gian chờ (Timeout)'
                    : 'Kiểm tra thất bại',
        message: getFriendlyGeminiErrorMessage(err, errType),
        errorType: errType,
      };
    }
  }
};
