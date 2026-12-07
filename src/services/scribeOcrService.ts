import type * as PdfJs from 'pdfjs-dist';
import type { OcrPageResult, UnifiedTextLine, UnifiedTextWord } from '../types/ocr';

export type ScribeOcrConfig = {
  languages: string[];
  dpi: number;
  maxWorkers: number;
  languagePath: string;
  recognitionConfigurationHash: string;
};

export function configurationHash(config: {
  languages: string[];
  dpi: number;
  modeAdv: string;
  preprocessingVersion: string;
  scribeVersion: string;
  languageModelVersion: string;
}): string {
  return stableHash(JSON.stringify(config));
}

export function stableHash(input: string): string {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index++) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function recognizePdfPage(
  page: PdfJs.PDFPageProxy,
  pageNumber: number,
  documentHash: string,
  config: ScribeOcrConfig,
  signal?: AbortSignal,
): Promise<OcrPageResult> {
  if (signal?.aborted) {
    throw new DOMException('OCR cancelled', 'AbortError');
  }

  const baseViewport = page.getViewport({ scale: 1 });
  const targetScale = config.dpi / 72;
  const maxPixels = 8192 * 8192;
  const naturalPixels =
    baseViewport.width * targetScale * baseViewport.height * targetScale;
  const boundedScale =
    naturalPixels > maxPixels
      ? targetScale * Math.sqrt(maxPixels / naturalPixels)
      : targetScale;

  const viewport = page.getViewport({ scale: boundedScale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) {
    throw new Error('Unable to create OCR rendering canvas');
  }

  try {
    await page.render({
      canvas,
      canvasContext: context,
      viewport,
    }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error('Unable to encode OCR page')),
        'image/png',
      );
    });
    const bytes = await blob.arrayBuffer();

    const scribeModule = await import('scribe.js-ocr');
    const scribe = scribeModule.default;
    scribe.opt.workerN = config.maxWorkers;
    scribe.opt.langPath = config.languagePath;
    scribe.opt.warningHandler = () => undefined;
    scribe.opt.errorHandler = () => undefined;

    const doc = await scribe.openDocument({ imageFiles: [bytes] });
    if (signal?.aborted) {
      await doc.close();
      throw new DOMException('OCR cancelled', 'AbortError');
    }

    await doc.recognize({
      langs: config.languages,
      modeAdv: 'combined',
      combineMode: 'none',
      signal,
    });

    const scribePage = doc.ocr.active?.[0];
    await doc.close();

    if (!scribePage) {
      return {
        documentHash,
        pageNumber,
        text: '',
        words: [],
        lines: [],
        confidence: 0,
        status: 'LOW_CONFIDENCE',
        pageDimensions: { width: canvas.width, height: canvas.height },
        pageRotation: viewport.rotation,
        configurationHash: config.recognitionConfigurationHash,
        cachedAt: Date.now(),
      };
    }

    const pageWidth = scribePage.dims?.width ?? canvas.width;
    const pageHeight = scribePage.dims?.height ?? canvas.height;
    const words: UnifiedTextWord[] = [];
    const lines: UnifiedTextLine[] = [];

    scribePage.lines.forEach((line: any, lineIndex: number) => {
      const lineWords: UnifiedTextWord[] = [];
      (line.words ?? []).forEach((word: any, wordIndex: number) => {
        const bbox = word.bbox ?? { left: 0, top: 0, right: 0, bottom: 0 };
        const order = words.length;
        const left = Math.max(0, Math.min(1, bbox.left / pageWidth));
        const top = Math.max(0, Math.min(1, bbox.top / pageHeight));
        const right = Math.max(left, Math.min(1, bbox.right / pageWidth));
        const bottom = Math.max(top, Math.min(1, bbox.bottom / pageHeight));
        const conf = typeof word.conf === 'number' ? word.conf : 0;
        const normalized: UnifiedTextWord = {
          id: `${documentHash}:p${pageNumber}:w${order}`,
          text: String(word.text ?? ''),
          page: pageNumber,
          order,
          confidence: conf,
          bounds: {
            left,
            top,
            width: right - left,
            height: bottom - top,
          },
        };
        words.push(normalized);
        lineWords.push(normalized);
      });

      if (lineWords.length) {
        const lineBbox = line.bbox ?? lineWords[0].bounds;
        const left = Math.max(0, Math.min(1, (lineBbox.left ?? 0) / pageWidth));
        const top = Math.max(0, Math.min(1, (lineBbox.top ?? 0) / pageHeight));
        const right = Math.max(left, Math.min(1, (lineBbox.right ?? pageWidth) / pageWidth));
        const bottom = Math.max(top, Math.min(1, (lineBbox.bottom ?? pageHeight) / pageHeight));
        const confidences = lineWords.map((word) => word.confidence);
        lines.push({
          id: `${documentHash}:p${pageNumber}:l${lineIndex}`,
          page: pageNumber,
          order: lineIndex,
          text: lineWords.map((word) => word.text).join(' ').trim(),
          confidence:
            confidences.reduce((sum, value) => sum + value, 0) /
            Math.max(1, confidences.length),
          bounds: {
            left,
            top,
            width: right - left,
            height: bottom - top,
          },
          wordIds: lineWords.map((word) => word.id),
        });
      }
    });

    const text = lines.map((line) => line.text).join('\n').trim();
    const confidence =
      words.length
        ? words.reduce((sum, word) => sum + word.confidence, 0) / words.length
        : 0;
    const status = text && confidence >= 60 ? 'COMPLETED' : 'LOW_CONFIDENCE';

    return {
      documentHash,
      pageNumber,
      text,
      words,
      lines,
      confidence,
      status,
      pageDimensions: { width: pageWidth, height: pageHeight },
      pageRotation: viewport.rotation,
      configurationHash: config.recognitionConfigurationHash,
      cachedAt: Date.now(),
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
