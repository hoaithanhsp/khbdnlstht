import assert from 'node:assert/strict';
import type { DocxTextAnchor } from '../types.ts';
import {
  createBilingualAnchorBatches,
  generateCompleteBilingualBlocks,
  getTranslatableBilingualAnchors,
  removeBilingualBlocks,
} from '../services/bilingualBatching.ts';

const anchors: DocxTextAnchor[] = Array.from({ length: 70 }, (_, index) => ({
  id: `DOCX_P_${String(index + 1).padStart(4, '0')}`,
  paragraphIndex: index,
  text: index === 34
    ? 'III. Tiến trình dạy học - Hoạt động 1: Khởi động'
    : `Nội dung giáo án đoạn ${index + 1}`,
  inTable: index >= 34,
  hasMathOrOle: index === 50,
}));

const initialBatches = createBilingualAnchorBatches(anchors);
assert.equal(initialBatches.length, 2);
assert.ok(initialBatches.every((batch) => batch.length <= 45));
assert.equal(
  getTranslatableBilingualAnchors([
    ...anchors,
    { id: 'DOCX_P_0071', paragraphIndex: 70, text: '1.', inTable: true, hasMathOrOle: false },
  ]).length,
  anchors.length
);

let translateRequestCount = 0;
const translatedProgress: number[] = [];
const buildResponse = (batch: DocxTextAnchor[]) => batch.map((anchor) => `
===BI_${anchor.id}===
English translation for ${anchor.id}
===END===`).join('\n');

const completeResult = await generateCompleteBilingualBlocks({
  anchors,
  translateBatch: async (batch) => {
    translateRequestCount += 1;
    // Mô phỏng model bị cắt đầu ra ở lô đầu tiên: chỉ trả 5 neo.
    return buildResponse(translateRequestCount === 1 ? batch.slice(0, 5) : batch);
  },
  onProgress: (completed) => translatedProgress.push(completed),
});

assert.equal(completeResult.translatedCount, anchors.length);
assert.equal((completeResult.text.match(/===BI_DOCX_P_\d+===/g) || []).length, anchors.length);
assert.ok(completeResult.text.includes('===BI_DOCX_P_0035==='));
assert.ok(completeResult.text.includes('===BI_DOCX_P_0070==='));
assert.ok(
  completeResult.text.indexOf('===BI_DOCX_P_0001===') <
  completeResult.text.indexOf('===BI_DOCX_P_0070===')
);
assert.ok(translateRequestCount > initialBatches.length, 'Phải tự gọi bù khi một lô bị thiếu.');
assert.equal(translatedProgress.at(-1), anchors.length);

assert.equal(
  removeBilingualBlocks(`===NLS_MỤC_TIÊU===\nNLS\n===END===\n${completeResult.text}`),
  '===NLS_MỤC_TIÊU===\nNLS\n===END==='
);

let failedSingleAnchorAttempts = 0;
await assert.rejects(
  () => generateCompleteBilingualBlocks({
    anchors: anchors.slice(0, 1),
    translateBatch: async () => {
      failedSingleAnchorAttempts += 1;
      return '';
    },
  }),
  /sau 3 lần thử/
);
assert.equal(failedSingleAnchorAttempts, 3);

console.log('Full bilingual batching: complete coverage, truncation recovery and missing-anchor guard passed.');
