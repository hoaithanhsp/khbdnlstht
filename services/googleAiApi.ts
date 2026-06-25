export const GOOGLE_AI_API_KEY_PATTERN = /^(?:AIzaSy|AQ)\S{8,}$/;

export const isValidGoogleAiApiKey = (key: string): boolean => {
  return GOOGLE_AI_API_KEY_PATTERN.test(key.trim());
};

export const GEMINI_MODEL_OPTIONS = [
  {
    id: "gemini-3.5-flash",
    name: "Gemini 3.5 Flash",
    desc: "GA, thong minh va on dinh",
  },
  {
    id: "gemini-3.1-flash-lite",
    name: "Gemini 3.1 Flash-Lite",
    desc: "Nhanh, tiet kiem chi phi",
  },
  {
    id: "gemini-3.1-pro-preview",
    name: "Gemini 3.1 Pro",
    desc: "Suy luan sau (Preview)",
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    desc: "On dinh, do tre thap",
  },
  {
    id: "gemini-2.5-flash-lite",
    name: "Gemini 2.5 Flash-Lite",
    desc: "Nhe va re cho fallback",
  },
  {
    id: "gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    desc: "Suy luan chat luong cao",
  },
] as const;

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

const FALLBACK_MODELS = [
  DEFAULT_GEMINI_MODEL,
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.1-pro-preview",
  "gemini-2.5-pro",
];

export type GeminiApiErrorType =
  | "INVALID_API_KEY"
  | "QUOTA_EXCEEDED"
  | "MODEL_OVERLOADED"
  | "UNKNOWN";

export const isSupportedGeminiModel = (model: string): boolean => {
  return GEMINI_MODEL_OPTIONS.some((option) => option.id === model);
};

export const getOrderedGeminiModels = (selectedModel?: string): string[] => {
  const preferredModel =
    selectedModel && isSupportedGeminiModel(selectedModel)
      ? selectedModel
      : DEFAULT_GEMINI_MODEL;

  return [
    preferredModel,
    ...FALLBACK_MODELS.filter((model) => model !== preferredModel),
  ];
};

export const getCleanGeminiErrorMessage = (error: any): string => {
  let message = error?.message || error?.toString?.() || "";

  if (typeof message === "string" && message.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(message);
      message = parsed?.error?.message || parsed?.message || message;
    } catch {
      // Keep the original SDK message when it is not valid JSON.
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

export const parseGeminiApiError = (error: any): GeminiApiErrorType => {
  const message = getCleanGeminiErrorMessage(error);
  const serialized = serializeError(error);
  const combined = `${message} ${serialized}`.toLowerCase();

  if (
    combined.includes("429") ||
    combined.includes("resource_exhausted") ||
    combined.includes("quota") ||
    combined.includes("rate limit")
  ) {
    return "QUOTA_EXCEEDED";
  }

  if (
    combined.includes("503") ||
    combined.includes("unavailable") ||
    combined.includes("high demand") ||
    combined.includes("overloaded") ||
    combined.includes("try again later")
  ) {
    return "MODEL_OVERLOADED";
  }

  if (
    combined.includes("401") ||
    combined.includes("403") ||
    combined.includes("api_key_invalid") ||
    combined.includes("api key not valid") ||
    combined.includes("invalid api key") ||
    combined.includes("permission_denied")
  ) {
    return "INVALID_API_KEY";
  }

  return "UNKNOWN";
};

export const getFriendlyGeminiErrorMessage = (
  error: any,
  errorType: GeminiApiErrorType
): string => {
  if (errorType === "INVALID_API_KEY") {
    return "API Key Google AI khong hop le hoac khong co quyen truy cap Gemini. Vui long kiem tra key trong phan cai dat.";
  }

  if (errorType === "QUOTA_EXCEEDED") {
    return "API Key da het quota hoac dang bi gioi han toc do. Vui long thu lai sau hoac dung key khac.";
  }

  if (errorType === "MODEL_OVERLOADED") {
    return "Model Gemini dang qua tai tam thoi. Ung dung da thu cac model du phong; vui long thu lai sau hoac chon model nhe hon.";
  }

  return (
    getCleanGeminiErrorMessage(error) ||
    "Da xay ra loi khong xac dinh khi ket noi voi Gemini."
  );
};
