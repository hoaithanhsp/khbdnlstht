import type { DocxTextAnchor } from '../types';

export const BILINGUAL_MAX_ANCHORS_PER_BATCH = 45;
export const BILINGUAL_MAX_SOURCE_CHARS_PER_BATCH = 14000;

export interface CompleteBilingualResult {
  text: string;
  requestCount: number;
  translatedCount: number;
}

export const getTranslatableBilingualAnchors = (
  anchors: DocxTextAnchor[]
): DocxTextAnchor[] => {
  // Số thứ tự/ký hiệu thuần túy không cần một dòng “bản dịch” riêng.
  return anchors.filter((anchor) => /\p{L}/u.test(anchor.text));
};

const getAnchorCost = (anchor: DocxTextAnchor): number => {
  return anchor.id.length + anchor.text.length + 50;
};

export const formatBilingualAnchorCatalog = (anchors: DocxTextAnchor[]): string => {
  return anchors.map((anchor) => {
    const flags = [
      anchor.inTable ? 'TRONG_BẢNG' : 'ĐOẠN_VĂN',
      anchor.hasMathOrOle ? 'CÓ_CÔNG_THỨC_HOẶC_OLE' : '',
    ].filter(Boolean).join(',');

    return `[${anchor.id}][${flags}] ${anchor.text}`;
  }).join('\n');
};

export const createBilingualAnchorBatches = (
  anchors: DocxTextAnchor[],
  maxAnchors = BILINGUAL_MAX_ANCHORS_PER_BATCH,
  maxSourceChars = BILINGUAL_MAX_SOURCE_CHARS_PER_BATCH
): DocxTextAnchor[][] => {
  const batches: DocxTextAnchor[][] = [];
  let currentBatch: DocxTextAnchor[] = [];
  let currentCost = 0;

  for (const anchor of anchors) {
    const anchorCost = getAnchorCost(anchor);
    const exceedsBatchLimit = currentBatch.length >= maxAnchors;
    const exceedsCharLimit = currentBatch.length > 0 && currentCost + anchorCost > maxSourceChars;

    if (exceedsBatchLimit || exceedsCharLimit) {
      batches.push(currentBatch);
      currentBatch = [];
      currentCost = 0;
    }

    currentBatch.push(anchor);
    currentCost += anchorCost;
  }

  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  return batches;
};

export const extractBilingualBlocks = (
  responseText: string,
  allowedAnchorIds: Set<string>
): Map<string, string> => {
  const blocks = new Map<string, string>();
  const blockRegex = /===BI_(DOCX_P_\d+)===\s*([\s\S]*?)\s*===END===/g;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(responseText)) !== null) {
    const anchorId = match[1];
    const content = match[2].trim();

    if (!allowedAnchorIds.has(anchorId) || !content) continue;
    blocks.set(anchorId, `===BI_${anchorId}===\n${content}\n===END===`);
  }

  return blocks;
};

export const removeBilingualBlocks = (text: string): string => {
  return text
    .replace(/===BI_DOCX_P_\d+===\s*[\s\S]*?\s*===END===/g, '')
    .trim();
};

export const generateCompleteBilingualBlocks = async ({
  anchors,
  translateBatch,
  onProgress,
}: {
  anchors: DocxTextAnchor[];
  translateBatch: (batch: DocxTextAnchor[]) => Promise<string>;
  onProgress?: (completed: number, total: number) => void;
}): Promise<CompleteBilingualResult> => {
  if (anchors.length === 0) {
    throw new Error('Không tìm thấy đoạn văn bản nào trong DOCX để tạo song ngữ toàn bộ.');
  }

  const translatedBlocks = new Map<string, string>();
  let requestCount = 0;
  const maxSingleAnchorAttempts = 3;

  const processBatch = async (
    batch: DocxTextAnchor[],
    singleAnchorAttempt = 1
  ): Promise<void> => {
    requestCount += 1;
    const responseText = await translateBatch(batch);
    const allowedIds = new Set(batch.map((anchor) => anchor.id));
    const returnedBlocks = extractBilingualBlocks(responseText, allowedIds);

    for (const [anchorId, block] of returnedBlocks) {
      translatedBlocks.set(anchorId, block);
    }

    onProgress?.(translatedBlocks.size, anchors.length);

    const missingAnchors = batch.filter((anchor) => !translatedBlocks.has(anchor.id));
    if (missingAnchors.length === 0) return;

    // Nếu model cắt đầu ra, chia đôi phần còn thiếu để mỗi lượt luôn đủ dung lượng.
    if (missingAnchors.length > 1) {
      const midpoint = Math.ceil(missingAnchors.length / 2);
      await processBatch(missingAnchors.slice(0, midpoint));
      await processBatch(missingAnchors.slice(midpoint));
      return;
    }

    if (singleAnchorAttempt >= maxSingleAnchorAttempts) {
      throw new Error(`AI chưa trả về bản dịch cho neo ${missingAnchors[0].id} sau ${maxSingleAnchorAttempts} lần thử.`);
    }

    await processBatch(missingAnchors, singleAnchorAttempt + 1);
  };

  for (const batch of createBilingualAnchorBatches(anchors)) {
    await processBatch(batch);
  }

  const stillMissing = anchors.filter((anchor) => !translatedBlocks.has(anchor.id));
  if (stillMissing.length > 0) {
    throw new Error(`Bản song ngữ chưa đủ ${stillMissing.length} đoạn; ứng dụng đã dừng để tránh xuất file thiếu.`);
  }

  return {
    text: anchors.map((anchor) => translatedBlocks.get(anchor.id)).join('\n\n'),
    requestCount,
    translatedCount: translatedBlocks.size,
  };
};
