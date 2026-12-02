import assert from 'node:assert/strict';
import {
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODELS,
  apiKeyManager,
  getOrderedGeminiModels,
  isGemini3Or4,
  isValidGoogleAiApiKey,
  normalizeGoogleAiApiKey,
  parseGeminiApiError,
  runWithGeminiModelFallback,
  runWithGeminiResilience,
} from '../services/googleAiApi.ts';

// 1. Model mặc định và chuỗi 6 model Free Tier sạch (api.md v5.0)
assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-4-hydrogen');
assert.deepEqual(FALLBACK_GEMINI_MODELS, [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
]);
assert.deepEqual(getOrderedGeminiModels('custom-model'), [
  'custom-model',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
]);
assert.equal(isGemini3Or4('gemini-4-hydrogen'), true);
assert.equal(isGemini3Or4('gemini-3.8-flash'), true);
assert.equal(isGemini3Or4('gemini-2.5-flash'), false);

// 2. Phân loại lỗi
assert.equal(parseGeminiApiError({ status: 401 }), 'INVALID_API_KEY');
assert.equal(parseGeminiApiError({ status: 403 }), 'PERMISSION_DENIED');
assert.equal(parseGeminiApiError({ status: 429 }), 'QUOTA_EXCEEDED');
assert.equal(parseGeminiApiError({ status: 429, message: 'requests per minute exceeded' }), 'RATE_LIMIT');
assert.equal(parseGeminiApiError({ status: 400 }), 'INVALID_ARGUMENT');
assert.equal(parseGeminiApiError({ status: 404 }), 'MODEL_NOT_AVAILABLE');
assert.equal(parseGeminiApiError({ status: 503 }), 'MODEL_OVERLOADED');
assert.equal(parseGeminiApiError({ status: 500 }), 'TRANSIENT_SERVER_ERROR');
assert.equal(parseGeminiApiError({ status: 502 }), 'TRANSIENT_SERVER_ERROR');
assert.equal(parseGeminiApiError({ status: 504 }), 'TRANSIENT_SERVER_ERROR');

// 3. Validation hỗ trợ cả AIza và AQ + normalize
assert.equal(isValidGoogleAiApiKey('AIzaSy1234567890'), true);
assert.equal(isValidGoogleAiApiKey('AQ1234567890'), true);
assert.equal(isValidGoogleAiApiKey('api_key="AIzaSy1234567890"'), true);
assert.equal(normalizeGoogleAiApiKey(' key: "AQ1234567890" '), 'AQ1234567890');
assert.equal(isValidGoogleAiApiKey('bad-key'), false);

// 4. Fallback model khi 503
const attemptedModels: string[] = [];
const fallbackEvents: Array<{ fromModel: string; toModel: string }> = [];
const fallbackResult = await runWithGeminiModelFallback({
  selectedModel: 'gemini-4-hydrogen',
  execute: async (model) => {
    attemptedModels.push(model);
    if (attemptedModels.length === 1) {
      throw { status: 503, message: 'high demand' };
    }
    return 'ok';
  },
  onFallback: ({ fromModel, toModel }) => fallbackEvents.push({ fromModel, toModel }),
});

assert.deepEqual(attemptedModels, ['gemini-4-hydrogen', 'gemini-3.8-flash']);
assert.equal(fallbackResult.data, 'ok');
assert.equal(fallbackResult.model, 'gemini-3.8-flash');
assert.deepEqual(fallbackEvents, [
  { fromModel: 'gemini-4-hydrogen', toModel: 'gemini-3.8-flash' },
]);

// 5. Xoay vòng nhiều API key trên cùng model rồi hạ model Free Tier khi 429
apiKeyManager.clearAllUserKeys();
const bulk = apiKeyManager.addKeysBulk('AIzaSyTestKeyOne00001\nAIzaSyTestKeyTwo00002');
assert.equal(bulk.added, 2);

const trace: string[] = [];
const multiKeyResult = await runWithGeminiResilience({
  selectedModel: 'gemini-4-hydrogen',
  provider: 'gemini',
  execute: async ({ model, apiKey }) => {
    trace.push(`${model}:${apiKey}`);
    if (model === 'gemini-4-hydrogen') {
      throw { status: 429, message: 'RESOURCE_EXHAUSTED daily quota' };
    }
    return 'success-on-fallback-model';
  },
});

assert.deepEqual(trace, [
  'gemini-4-hydrogen:AIzaSyTestKeyOne00001',
  'gemini-4-hydrogen:AIzaSyTestKeyTwo00002',
  'gemini-3.8-flash:AIzaSyTestKeyTwo00002',
]);
assert.equal(multiKeyResult.model, 'gemini-3.8-flash');
assert.equal(multiKeyResult.data, 'success-on-fallback-model');

apiKeyManager.clearAllUserKeys();
console.log('All v5.0 multi-key rotation, fallback, and API-key assertions passed.');
