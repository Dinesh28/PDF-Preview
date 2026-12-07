export type OcrPageStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'LOW_CONFIDENCE'
  | 'CANCELLED';

export type OcrPageClassification =
  | 'NATIVE_TEXT'
  | 'SCANNED'
  | 'MIXED'
  | 'EMPTY'
  | 'OCR_REQUIRED'
  | 'TEXT_EXTRACTION_FAILED';

export type OcrOptions = {
  languages?: string[];
  dpi?: number;
  maxWorkers?: number;
  enableCache?: boolean;
  processingMode?: 'visible-pages' | 'all-pages';
  languagePath?: string;
  tenantId?: string;
};

export type OcrProgress = {
  totalPages: number;
  requiredPages: number;
  completedPages: number;
  failedPages: number;
  currentPage?: number;
};

export type UnifiedTextWord = {
  id: string;
  text: string;
  page: number;
  order: number;
  confidence: number;
  bounds: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
};

export type UnifiedTextLine = {
  id: string;
  page: number;
  order: number;
  text: string;
  confidence: number;
  bounds: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  wordIds: string[];
};

export type OcrPageResult = {
  documentHash: string;
  pageNumber: number;
  text: string;
  words: UnifiedTextWord[];
  lines: UnifiedTextLine[];
  confidence: number;
  status: 'COMPLETED' | 'LOW_CONFIDENCE';
  pageDimensions: { width: number; height: number };
  pageRotation: number;
  configurationHash: string;
  cachedAt: number;
};
