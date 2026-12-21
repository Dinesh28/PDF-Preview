import path from 'path';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const pdfjsWasmDirectory = path.resolve(
  __dirname,
  'node_modules/pdfjs-dist/wasm',
);
const pdfjsWasmFiles = readdirSync(pdfjsWasmDirectory);

const pdfjsWasmAssets: Plugin = {
  name: 'pdfjs-wasm-assets',
  configureServer(server) {
    server.middlewares.use('/pdfjs-wasm', (request, response, next) => {
      const fileName = new URL(
        request.url ?? '',
        'http://localhost',
      ).pathname.slice(1);

      if (!pdfjsWasmFiles.includes(fileName)) {
        next();
        return;
      }

      response.setHeader(
        'Content-Type',
        fileName.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
      );
      response.end(
        readFileSync(path.join(pdfjsWasmDirectory, fileName)),
      );
    });
  },
  generateBundle() {
    pdfjsWasmFiles.forEach((fileName) => {
      this.emitFile({
        type: 'asset',
        fileName: `pdfjs-wasm/${fileName}`,
        source: readFileSync(path.join(pdfjsWasmDirectory, fileName)),
      });
    });
  },
};

export default defineConfig({
  optimizeDeps: {
    exclude: ['scribe.js-ocr'],
  },
  resolve: {
    alias: {
      '@scribe.js/canvas': path.resolve(
        __dirname,
        'src/vendor/browserCanvasShim.ts',
      ),
      '@scribe.js/canvas-linux-x64-gnu': path.resolve(
        __dirname,
        'src/vendor/browserCanvasShim.ts',
      ),
    },
  },
  plugins: [react(), pdfjsWasmAssets],
  server: {
    port: 4173,
  },
  build: {
    lib: {
      entry: path.resolve(__dirname, 'src/index.ts'),
      name: 'PdfTagViewer',
      formats: ['es', 'cjs'],
      fileName: (format) => `react-pdf-tag-viewer.${format}.js`,
    },
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        '@mui/material',
        '@mui/icons-material',
        '@emotion/react',
        '@emotion/styled',
        'scribe.js-ocr',
      ],
      output: {
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
          '@mui/material': 'MaterialUI',
          '@mui/icons-material': 'MaterialUIIcons',
          '@emotion/react': 'EmotionReact',
          '@emotion/styled': 'EmotionStyled',
        },
      },
    },
  },
});
