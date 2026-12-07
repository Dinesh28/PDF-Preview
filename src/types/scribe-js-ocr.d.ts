declare module 'scribe.js-ocr' {
  type ScribeDocument = {
    ocr: {
      active?: Array<{
        dims: { width: number; height: number };
        angle: number;
        lines: Array<{
          bbox: { left: number; top: number; right: number; bottom: number };
          words: Array<{
            text: string;
            conf: number;
            bbox: { left: number; top: number; right: number; bottom: number };
          }>;
        }>;
      }>;
    };
    recognize(options: {
      langs: string[];
      modeAdv: 'combined';
      combineMode: 'none';
      signal?: AbortSignal;
    }): Promise<unknown>;
    close(): Promise<void>;
  };

  type ScribeApi = {
    opt: {
      workerN: number;
      langPath: string;
      warningHandler: (message: unknown) => void;
      errorHandler: (message: unknown) => void;
    };
    openDocument(files: {
      imageFiles: ArrayBuffer[];
      pdfFiles?: ArrayBuffer[];
      ocrFiles?: ArrayBuffer[];
    }): Promise<ScribeDocument>;
  };

  const scribe: ScribeApi;
  export default scribe;
}
