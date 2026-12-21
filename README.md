# react-pdf-tag-viewer

A reusable React + TypeScript library for PDF tagging and annotation preview using PDF.js.

## Usage

Install the library in your application:

```bash
npm install react-pdf-tag-viewer pdfjs-dist @mui/material @mui/icons-material @emotion/react @emotion/styled react react-dom
```

Use the `PdfTagViewer` component in your React app:

```tsx
import React from 'react';
import { PdfTagViewer, PdfAnnotation } from 'react-pdf-tag-viewer';

const annotations: PdfAnnotation[] = [
  { page: 1, text: 'Example section', type: 'section' },
  { page: 1, text: 'Example question', type: 'question' },
];

export default function App() {
  return (
    <PdfTagViewer
      fileUrl="https://mozilla.github.io/pdf.js/web/compressed.tracemonkey-pldi-09.pdf"
      annotations={annotations}
    />
  );
}
```

## Optional OCR

OCR is disabled by default and can be enabled per viewer:

```tsx
<PdfTagViewer
  fileUrl="/documents/sample.pdf"
  annotations={annotations}
  enableOcr
  ocrOptions={{
    languages: ['eng'],
    dpi: 300,
    maxWorkers: 1,
    enableCache: true,
    processingMode: 'visible-pages',
    tenantId: 'customer-123',
  }}
/>
```

The implementation uses Scribe.js 0.18.3 with a custom selectable word layer. OCR runs only
for pages classified as needing OCR; native PDF.js text layers remain unchanged. Recognized
pages are cached in IndexedDB using a SHA-256 document fingerprint, OCR configuration, page
number, and optional tenant isolation key. Set `enableCache: false` to disable persistent OCR
data.

The English `eng.traineddata.gz` model is included in this package's `dist/tessdata` public
assets and served from `/tessdata/` by default. Applications using additional languages must
provide matching self-hosted `.traineddata.gz` assets and set `ocrOptions.languagePath`.

If the host application uses Vite, exclude Scribe.js from dependency optimization so its
module-relative font assets resolve from the installed package:

```ts
export default defineConfig({
  optimizeDeps: {
    exclude: ['scribe.js-ocr'],
  },
});
```
