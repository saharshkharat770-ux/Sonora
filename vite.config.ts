import fs from 'node:fs';
import path from 'node:path';
import { build as viteBuild, defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Enables SONORA's production dist/index.html to work seamlessly both over HTTP/HTTPS
 * (GitHub Pages, Vite Preview) AND when double-clicked directly from local disk via file://.
 */
function sonoraUniversalBundlePlugin(): Plugin {
  let outDir = 'dist';

  return {
    name: 'sonora-universal-bundle',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html
          .replace(/<script\s+data-sonora-dev-redirect>[\s\S]*?<\/script>\s*/gi, '')
          .replace(/<link\s+rel="modulepreload"[^>]*>\s*/gi, '')
          .replace(/\s+crossorigin(?:="[^"]*")?/gi, '')
          .replace(/<script\s+type="module"([^>]*)><\/script>/gi, '<script defer$1></script>');
      },
    },
    async closeBundle() {
      const distFfmpegDir = path.resolve(outDir, 'ffmpeg');
      const bridgeDir = path.join(distFfmpegDir, 'file-bridge');
      fs.mkdirSync(distFfmpegDir, { recursive: true });
      fs.mkdirSync(bridgeDir, { recursive: true });

      // 1. Emit ES module worker for HTTP/HTTPS (GitHub Pages & vite preview)
      const esmWorkerRes = await viteBuild({
        configFile: false,
        logLevel: 'silent',
        build: {
          write: false,
          emptyOutDir: false,
          target: 'es2022',
          lib: {
            entry: path.resolve('src/workers/ffmpeg.worker.ts'),
            formats: ['es'],
            fileName: () => 'sonora-worker.js',
          },
        },
      });
      const esmOutput = Array.isArray(esmWorkerRes) ? esmWorkerRes[0] : esmWorkerRes;
      if (esmOutput && 'output' in esmOutput) {
        const chunk = esmOutput.output.find((o) => o.type === 'chunk');
        if (chunk && 'code' in chunk) {
          fs.writeFileSync(path.join(distFfmpegDir, 'sonora-worker.js'), chunk.code);
        }
      }

      // 2. Emit IIFE worker wrapped as classic script payload for file:// direct opening
      const iifeWorkerRes = await viteBuild({
        configFile: false,
        logLevel: 'silent',
        build: {
          write: false,
          emptyOutDir: false,
          target: 'es2022',
          lib: {
            entry: path.resolve('src/workers/ffmpeg.worker.ts'),
            name: 'SonoraWorker',
            formats: ['iife'],
            fileName: () => 'sonora-worker-iife.js',
          },
        },
      });
      const iifeOutput = Array.isArray(iifeWorkerRes) ? iifeWorkerRes[0] : iifeWorkerRes;
      if (iifeOutput && 'output' in iifeOutput) {
        const chunk = iifeOutput.output.find((o) => o.type === 'chunk');
        if (chunk && 'code' in chunk) {
          fs.writeFileSync(
            path.join(bridgeDir, 'sonora-worker.js'),
            `window.__SONORA_FILE_WORKER_JS__ = ${JSON.stringify(chunk.code)};\n`,
          );
        }
      }
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? './',
  plugins: [react(), tailwindcss(), sonoraUniversalBundlePlugin()],
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        codeSplitting: false,
        entryFileNames: 'assets/sonora-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
