import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { fingerprintUrl } from '../utils/documentFingerprint';
import { cacheOcrPage, getCachedOcrPage } from '../services/ocrCacheService';
import { OcrQueueService } from '../services/ocrQueueService';
import {
  configurationHash,
  recognizePdfPage,
  type ScribeOcrConfig,
} from '../services/scribeOcrService';
import type {
  OcrOptions,
  OcrPageClassification,
  OcrPageResult,
  OcrPageStatus,
  OcrProgress,
} from '../types/ocr';

type UsePdfOcrParams = {
  enabled: boolean;
  fileUrl: string;
  pdfDoc: PDFDocumentProxy | null;
  options?: OcrOptions;
  visiblePages: number[];
  onStart?: () => void;
  onProgress?: (progress: OcrProgress) => void;
  onComplete?: () => void;
  onError?: (error: Error, page?: number) => void;
};

export function usePdfOcr({
  enabled,
  fileUrl,
  pdfDoc,
  options,
  visiblePages,
  onStart,
  onProgress,
  onComplete,
  onError,
}: UsePdfOcrParams) {
  const [documentHash, setDocumentHash] = useState('');
  const [classifications, setClassifications] = useState<Record<number, OcrPageClassification>>({});
  const [statuses, setStatuses] = useState<Record<number, OcrPageStatus>>({});
  const [results, setResults] = useState<Record<number, OcrPageResult>>({});
  const [progress, setProgress] = useState<OcrProgress>({
    totalPages: 0,
    requiredPages: 0,
    completedPages: 0,
    failedPages: 0,
  });

  const abortRef = useRef<AbortController | null>(null);
  const queueRef = useRef<OcrQueueService | null>(null);
  const fingerprintRunRef = useRef(0);
  const processingRef = useRef<Set<number>>(new Set());
  const requiredRef = useRef<Set<number>>(new Set());
  const resultsRef = useRef<Record<number, OcrPageResult>>({});
  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;

  const configRef = useRef<ScribeOcrConfig>({
    languages: options?.languages ?? ['eng'],
    dpi: options?.dpi ?? 300,
    maxWorkers: options?.maxWorkers ?? 1,
    languagePath: options?.languagePath ?? new URL('/tessdata/', document.baseURI).href,
    recognitionConfigurationHash: '',
  });

  configRef.current = {
    languages: options?.languages ?? ['eng'],
    dpi: options?.dpi ?? 300,
    maxWorkers: options?.maxWorkers ?? 1,
    languagePath: options?.languagePath ?? new URL('/tessdata/', document.baseURI).href,
    recognitionConfigurationHash: configurationHash({
      languages: options?.languages ?? ['eng'],
      dpi: options?.dpi ?? 300,
      modeAdv: 'combined',
      preprocessingVersion: 'fixed-v1',
      scribeVersion: '0.18.3',
      languageModelVersion: 'eng-fast-4.0',
    }),
  };

  const publishProgress = useCallback((
    requiredPages: Set<number>,
    nextStatuses: Record<number, OcrPageStatus>,
  ) => {
    const required = Array.from(requiredPages);
    const completed = required.filter((page) =>
      nextStatuses[page] === 'COMPLETED' || nextStatuses[page] === 'LOW_CONFIDENCE',
    ).length;
    const failed = required.filter((page) => nextStatuses[page] === 'FAILED').length;
    const next: OcrProgress = {
      totalPages: pdfDoc?.numPages ?? 0,
      requiredPages: required.length,
      completedPages: completed,
      failedPages: failed,
    };
    setProgress(next);
    onProgress?.(next);
  }, [onProgress, pdfDoc]);

  const setPageStatus = useCallback((pageNumber: number, status: OcrPageStatus) => {
    const nextStatuses = {
      ...statusesRef.current,
      [pageNumber]: status,
    };
    statusesRef.current = nextStatuses;
    setStatuses((previous) => ({
      ...previous,
      [pageNumber]: status,
    }));
    publishProgress(requiredRef.current, nextStatuses);
  }, [publishProgress]);

  const processPage = useCallback(async (pageNumber: number, hash: string) => {
    if (
      !pdfDoc ||
      processingRef.current.has(pageNumber) ||
      !requiredRef.current.has(pageNumber) ||
      resultsRef.current[pageNumber] ||
      statusesRef.current[pageNumber] === 'COMPLETED' ||
      statusesRef.current[pageNumber] === 'LOW_CONFIDENCE'
    ) {
      return;
    }
    processingRef.current.add(pageNumber);
    const config = configRef.current;

    setPageStatus(pageNumber, 'PROCESSING');

    try {
      const cached = options?.enableCache === false
        ? null
        : await getCachedOcrPage(
            hash,
            pageNumber,
            config.recognitionConfigurationHash,
            options?.tenantId,
          );
      let result = cached;
      if (!result) {
        const page: PDFPageProxy = await pdfDoc.getPage(pageNumber);
        result = await recognizePdfPage(
          page,
          pageNumber,
          hash,
          config,
          abortRef.current?.signal,
        );
        if (options?.enableCache !== false) {
          await cacheOcrPage(result, options?.tenantId);
        }
      }

      if (abortRef.current?.signal.aborted) return;
      resultsRef.current = { ...resultsRef.current, [pageNumber]: result };
      setResults(resultsRef.current);
      setPageStatus(
        pageNumber,
        result.status === 'LOW_CONFIDENCE' ? 'LOW_CONFIDENCE' : 'COMPLETED',
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        statusesRef.current = {
          ...statusesRef.current,
          [pageNumber]: 'CANCELLED',
        };
        setStatuses((previous) => ({ ...previous, [pageNumber]: 'CANCELLED' }));
        return;
      }
      const ocrError = error instanceof Error ? error : new Error(String(error));
      setPageStatus(pageNumber, 'FAILED');
      onError?.(ocrError, pageNumber);
    } finally {
      processingRef.current.delete(pageNumber);
    }
  }, [onError, options?.enableCache, options?.tenantId, pdfDoc, setPageStatus]);

  const processPages = useCallback(async (pageNumbers: number[]) => {
    if (!enabled || !pdfDoc || !documentHash) return;
    const hash = documentHash;
    queueRef.current ??= new OcrQueueService(configRef.current.maxWorkers);
    onStart?.();
    await Promise.all(
      pageNumbers
        .filter((pageNumber) => requiredRef.current.has(pageNumber))
        .map((pageNumber) =>
          queueRef.current!.enqueue(() => processPage(pageNumber, hash)),
        ),
    );
    const remaining = Array.from(requiredRef.current).filter((pageNumber) =>
      statusesRef.current[pageNumber] !== 'COMPLETED' &&
      statusesRef.current[pageNumber] !== 'LOW_CONFIDENCE',
    );
    if (remaining.length === 0) onComplete?.();
  }, [documentHash, enabled, onComplete, onStart, pdfDoc, processPage]);

  useEffect(() => {
    if (!enabled || !pdfDoc || !fileUrl) {
      setDocumentHash('');
      setClassifications({});
      setStatuses({});
      statusesRef.current = {};
      setResults({});
      resultsRef.current = {};
      requiredRef.current.clear();
      return;
    }

    const run = ++fingerprintRunRef.current;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    let cancelled = false;

    void (async () => {
      try {
        const hash = await fingerprintUrl(fileUrl);
        if (cancelled || run !== fingerprintRunRef.current) return;
        setDocumentHash(hash);
        setResults({});
        resultsRef.current = {};

        const nextClassifications: Record<number, OcrPageClassification> = {};
        const nextStatuses: Record<number, OcrPageStatus> = {};
        const required = new Set<number>();

        for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
          try {
            const page = await pdfDoc.getPage(pageNumber);
            const textContent = await page.getTextContent();
            const usableItems = (textContent.items as any[]).filter(
              (item) => 'str' in item && String(item.str).trim().length > 0,
            );
            const characters = usableItems.reduce(
              (sum, item) => sum + String(item.str).replace(/\s/g, '').length,
              0,
            );

            let classification: OcrPageClassification;
            if (usableItems.length === 0) classification = 'SCANNED';
            else if (characters < 40) classification = 'MIXED';
            else classification = 'NATIVE_TEXT';

            nextClassifications[pageNumber] = classification;
            if (classification === 'NATIVE_TEXT') {
              nextStatuses[pageNumber] = 'NOT_REQUIRED';
            } else {
              required.add(pageNumber);
              const config = configRef.current;
              const cached = await getCachedOcrPage(
                hash,
                pageNumber,
                config.recognitionConfigurationHash,
                options?.tenantId,
              );
              if (cached) {
                resultsRef.current[pageNumber] = cached;
                nextStatuses[pageNumber] =
                  cached.status === 'LOW_CONFIDENCE' ? 'LOW_CONFIDENCE' : 'COMPLETED';
              } else {
                nextStatuses[pageNumber] = 'PENDING';
              }
            }
          } catch {
            nextClassifications[pageNumber] = 'TEXT_EXTRACTION_FAILED';
            required.add(pageNumber);
            nextStatuses[pageNumber] = 'PENDING';
          }
        }

        if (cancelled || run !== fingerprintRunRef.current) return;
        requiredRef.current = required;
        setClassifications(nextClassifications);
        setStatuses(nextStatuses);
        statusesRef.current = nextStatuses;
        setResults(resultsRef.current);
        publishProgress(required, nextStatuses);
      } catch (error) {
        if (!cancelled) {
          onError?.(error instanceof Error ? error : new Error(String(error)));
        }
      }
    })();

    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [enabled, fileUrl, onError, options?.tenantId, pdfDoc, publishProgress]);

  useEffect(() => {
    if (!enabled || !documentHash) return;
    if (options?.processingMode === 'all-pages') {
      void processPages(Array.from({ length: pdfDoc?.numPages ?? 0 }, (_, index) => index + 1));
    } else {
      void processPages(visiblePages);
    }
  }, [documentHash, enabled, options?.processingMode, pdfDoc, processPages, visiblePages]);

  const retryPage = useCallback((pageNumber: number) => {
    if (!documentHash) return;
    void processPage(pageNumber, documentHash);
  }, [documentHash, processPage]);

  return {
    documentHash,
    classifications,
    statuses,
    results,
    progress,
    retryPage,
    processAllPages: () => {
      if (pdfDoc) {
        void processPages(Array.from(
          { length: pdfDoc.numPages },
          (_, index) => index + 1,
        ));
      }
    },
  };
}
