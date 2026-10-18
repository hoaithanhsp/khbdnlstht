import assert from 'node:assert/strict';
import {
  DEFAULT_GEMINI_MODEL,
  getOrderedGeminiModels,
  isValidGoogleAiApiKey,
  parseGeminiApiError,
  runWithGeminiModelFallback,
} from '../services/googleAiApi.ts';

assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.8-flash');
assert.deepEqual(getOrderedGeminiModels('custom-model'), [
  'custom-model',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
]);

assert.equal(parseGeminiApiError({ status: 401 }), 'INVALID_API_KEY');
assert.equal(parseGeminiApiError({ status: 403 }), 'PERMISSION_DENIED');
assert.equal(parseGeminiApiError({ status: 429 }), 'QUOTA_EXCEEDED');
assert.equal(parseGeminiApiError({ status: 400 }), 'INVALID_ARGUMENT');
assert.equal(parseGeminiApiError({ status: 404 }), 'MODEL_NOT_AVAILABLE');
assert.equal(parseGeminiApiError({ status: 503 }), 'MODEL_OVERLOADED');
assert.equal(parseGeminiApiError({ status: 500 }), 'TRANSIENT_SERVER_ERROR');
assert.equal(parseGeminiApiError({ status: 502 }), 'TRANSIENT_SERVER_ERROR');
assert.equal(parseGeminiApiError({ status: 504 }), 'TRANSIENT_SERVER_ERROR');

assert.equal(isValidGoogleAiApiKey('AIzaSy12345678'), true);
assert.equal(isValidGoogleAiApiKey('AQ12345678'), true);
assert.equal(isValidGoogleAiApiKey('bad-key'), false);

const attemptedModels: string[] = [];
const fallbackEvents: Array<{ fromModel: string; toModel: string }> = [];
const fallbackResult = await runWithGeminiModelFallback({
  selectedModel: 'gemini-3.8-flash',
  execute: async (model) => {
    attemptedModels.push(model);
    if (attemptedModels.length === 1) {
      throw { status: 503, message: 'high demand' };
    }
    return 'ok';
  },
  onFallback: ({ fromModel, toModel }) => fallbackEvents.push({ fromModel, toModel }),
});

assert.deepEqual(attemptedModels, ['gemini-3.8-flash', 'gemini-3.7-flash']);
assert.equal(fallbackResult.data, 'ok');
assert.equal(fallbackResult.model, 'gemini-3.7-flash');
assert.deepEqual(fallbackEvents, [
  { fromModel: 'gemini-3.8-flash', toModel: 'gemini-3.7-flash' },
]);

let quotaAttempts = 0;
await assert.rejects(
  () => runWithGeminiModelFallback({
    execute: async () => {
      quotaAttempts += 1;
      throw { status: 429, message: 'RESOURCE_EXHAUSTED' };
    },
  }),
  /hết quota/
);
assert.equal(quotaAttempts, 1);

console.log('Fallback and API-key assertions passed.');
