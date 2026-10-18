export const GOOGLE_AI_API_KEY_STORAGE_KEY = "gemini_api_key";
export const LEGACY_GOOGLE_AI_API_KEY_STORAGE_KEY = "GEMINI_API_KEY";
export const GEMINI_MODEL_STORAGE_KEY = "gemini_model_id_v38";
export const LEGACY_GEMINI_MODEL_STORAGE_KEY = "GEMINI_MODEL_ID";

export const GOOGLE_AI_API_KEY_PATTERN = /^(?:AIzaSy|AQ)\S{8,}$/;

export const isValidGoogleAiApiKey = (key: string): boolean => {
  return GOOGLE_AI_API_KEY_PATTERN.test(key.trim());
};

export const GEMINI_MODEL_OPTIONS = [
  {
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    desc: "Mặc định mới nhất (GA), thông minh và ổn định nhất cho tác vụ đa bước",
  },
  {
    id: "gemini-3.7-flash",
    name: "Gemini 3.7 Flash",
    desc: "GA, tốc độ cao, thực thi đa bước đáng tin cậy",
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    desc: "GA, siêu nhanh, chịu tải cao và tiết kiệm chi phí",
  },
  {
    id: "gemini-3.6-flash",
    name: "Gemini 3.6 Flash",
    desc: "GA, cân bằng tốc độ và đa phương thức",
  },
  {
    id: "gemini-3.5-flash",
    name: "Gemini 3.5 Flash",
    desc: "GA, dự phòng ổn định",
  },
  {
    id: "gemini-3.1-flash-lite",
    name: "Gemini 3.1 Flash-Lite",
    desc: "Ổn định, tương thích ngược",
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    desc: "Dự phòng cuối chuỗi",
  },
] as const;

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

export const FALLBACK_GEMINI_MODELS = [
  DEFAULT_GEMINI_MODEL,
  "gemini-3.7-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
] as const;

export type GeminiApiErrorType =
  | "INVALID_API_KEY"
  | "PERMISSION_DENIED"
  | "QUOTA_EXCEEDED"
  | "INVALID_ARGUMENT"
  | "MODEL_OVERLOADED"
  | "MODEL_NOT_AVAILABLE"
  | "TRANSIENT_SERVER_ERROR"
  | "UNKNOWN";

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

export const isSupportedGeminiModel = (model: string): boolean => {
  return GEMINI_MODEL_OPTIONS.some((option) => option.id === model);
};

export const getOrderedGeminiModels = (selectedModel?: string): string[] => {
  const preferredModel = selectedModel?.trim() || DEFAULT_GEMINI_MODEL;

  return [preferredModel, ...FALLBACK_GEMINI_MODELS].filter(
    (model, index, models) => models.indexOf(model) === index
  );
};

export const getCleanGeminiErrorMessage = (error: any): string => {
  let message = error?.message || error?.toString?.() || "";

  if (typeof message === "string" && message.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(message);
      message = parsed?.error?.message || parsed?.message || message;
    } catch {
      // Giữ thông báo gốc của SDK nếu chuỗi không phải JSON hợp lệ.
    }
  }

  return typeof message === "string" ? message : String(message);
};

const serializeError = (error: any): string => {
  try {
    return JSON.stringify(error, Object.getOwnPropertyNames(error));
  } catch {
    return "";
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

export const parseGeminiApiError = (error: any): GeminiApiErrorType => {
  const message = getCleanGeminiErrorMessage(error);
  const serialized = serializeError(error);
  const combined = `${message} ${serialized}`.toLowerCase();
  const status = getErrorStatus(error);

  if (
    status === 429 ||
    combined.includes("resource_exhausted") ||
    combined.includes("quota") ||
    combined.includes("rate limit")
  ) {
    return "QUOTA_EXCEEDED";
  }

  if (
    status === 401 ||
    combined.includes("api_key_invalid") ||
    combined.includes("api key not valid") ||
    combined.includes("invalid api key")
  ) {
    return "INVALID_API_KEY";
  }

  if (status === 403 || combined.includes("permission_denied")) {
    return "PERMISSION_DENIED";
  }

  if (status === 400 || combined.includes("invalid_argument")) {
    return "INVALID_ARGUMENT";
  }

  if (
    status === 404 ||
    combined.includes("not_found") ||
    combined.includes("model not found") ||
    combined.includes("model is not available")
  ) {
    return "MODEL_NOT_AVAILABLE";
  }

  if (
    status === 503 ||
    combined.includes("unavailable") ||
    combined.includes("high demand") ||
    combined.includes("overloaded") ||
    combined.includes("try again later") ||
    combined.includes("temporarily unavailable")
  ) {
    return "MODEL_OVERLOADED";
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 504 ||
    combined.includes("internal") ||
    combined.includes("deadline_exceeded") ||
    combined.includes("bad gateway") ||
    combined.includes("fetch failed") ||
    combined.includes("failed to fetch") ||
    combined.includes("networkerror") ||
    combined.includes("econnreset") ||
    combined.includes("etimedout")
  ) {
    return "TRANSIENT_SERVER_ERROR";
  }

  return "UNKNOWN";
};

export const isGeminiFallbackError = (errorType: GeminiApiErrorType): boolean => {
  return (
    errorType === "MODEL_OVERLOADED" ||
    errorType === "MODEL_NOT_AVAILABLE" ||
    errorType === "TRANSIENT_SERVER_ERROR"
  );
};

export const getGeminiFallbackReason = (errorType: GeminiApiErrorType): string => {
  if (errorType === "MODEL_OVERLOADED") return "model đang quá tải hoặc tạm thời không sẵn sàng";
  if (errorType === "MODEL_NOT_AVAILABLE") return "model hoặc endpoint không còn khả dụng";
  return "dịch vụ Gemini gặp lỗi máy chủ tạm thời";
};

export const getFriendlyGeminiErrorMessage = (
  error: any,
  errorType: GeminiApiErrorType
): string => {
  if (errorType === "INVALID_API_KEY") {
    return "API Key không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại trong Cài đặt.";
  }

  if (errorType === "PERMISSION_DENIED") {
    return "API key không có quyền truy cập Gemini API.";
  }

  if (errorType === "QUOTA_EXCEEDED") {
    return "Đã hết quota hoặc vượt giới hạn tốc độ API. Vui lòng đợi rồi thử lại.";
  }

  if (errorType === "INVALID_ARGUMENT") {
    return "Yêu cầu gửi tới Gemini chưa hợp lệ. Ứng dụng đã dừng để tránh phát sinh thêm request.";
  }

  if (errorType === "MODEL_OVERLOADED") {
    return "Model đang quá tải; ứng dụng đã thử toàn bộ model dự phòng. Vui lòng thử lại sau.";
  }

  if (errorType === "MODEL_NOT_AVAILABLE") {
    return "Các model Gemini khả dụng trong chuỗi dự phòng đều không thể truy cập. Vui lòng thử lại sau.";
  }

  if (errorType === "TRANSIENT_SERVER_ERROR") {
    return "Dịch vụ Gemini đang gặp lỗi máy chủ tạm thời sau khi đã thử các model dự phòng. Vui lòng thử lại sau.";
  }

  return (
    getCleanGeminiErrorMessage(error) ||
    "Đã xảy ra lỗi không xác định khi kết nối với Gemini."
  );
};

export const runWithGeminiModelFallback = async <T>({
  selectedModel,
  execute,
  onFallback,
}: {
  selectedModel?: string;
  execute: (model: string) => Promise<T>;
  onFallback?: (event: GeminiFallbackEvent) => void;
}): Promise<GeminiModelResult<T>> => {
  const models = getOrderedGeminiModels(selectedModel);
  let lastError: any = null;
  let lastErrorType: GeminiApiErrorType = "UNKNOWN";

  for (let index = 0; index < models.length; index++) {
    const model = models[index];

    try {
      const data = await execute(model);
      return { data, model };
    } catch (error: any) {
      const errorType = parseGeminiApiError(error);
      lastError = error;
      lastErrorType = errorType;
      console.error(`Gemini model ${model} failed (${errorType}).`, error);

      const nextModel = models[index + 1];
      if (!nextModel || !isGeminiFallbackError(errorType)) {
        throw new Error(getFriendlyGeminiErrorMessage(error, errorType));
      }

      const reason = getGeminiFallbackReason(errorType);
      console.warn(`Switching Gemini model from ${model} to ${nextModel}: ${reason}.`);
      onFallback?.({
        fromModel: model,
        toModel: nextModel,
        reason: errorType,
        message: reason,
      });
    }
  }

  throw new Error(getFriendlyGeminiErrorMessage(lastError, lastErrorType));
};
