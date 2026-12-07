export { default as PdfTagViewer } from './components/PdfTagViewer';
export type { PdfTagViewerProps } from './components/PdfTagViewer';
export type {
  InternalAnnotation,
  PdfAnnotation,
  PdfAnnotationType,
  PersistedAnnotation,
  PageMatchRect,
  DetectedTag,
  ParagraphBlock,
  SelectedParagraph,
} from './types';
export {
  fromPersistedAnnotation,
  toPersistedAnnotation,
} from './utils/annotationManager';
export type {
  OcrOptions,
  OcrProgress,
  OcrPageStatus,
  OcrPageClassification,
  OcrPageResult,
  UnifiedTextWord,
  UnifiedTextLine,
} from './types/ocr';
