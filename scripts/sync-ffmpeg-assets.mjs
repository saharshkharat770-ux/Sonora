import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function copyDirFiles(srcDir, destDir, files) {
  if (!fs.existsSync(srcDir)) {
    throw new Error(`Missing FFmpeg package directory: ${srcDir}`);
  }
  fs.mkdirSync(destDir, { recursive: true });
  for (const file of files) {
    const srcPath = path.join(srcDir, file);
    const destPath = path.join(destDir, file);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing expected FFmpeg asset: ${srcPath}`);
    }
    const srcStat = fs.statSync(srcPath);
    const destExists = fs.existsSync(destPath);
    if (!destExists || fs.statSync(destPath).size !== srcStat.size) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const coreSrc = path.join(rootDir, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const coreDest = path.join(rootDir, 'public', 'ffmpeg', 'core');
copyDirFiles(coreSrc, coreDest, ['ffmpeg-core.js', 'ffmpeg-core.wasm']);

const coreMtSrc = path.join(rootDir, 'node_modules', '@ffmpeg', 'core-mt', 'dist', 'esm');
const coreMtDest = path.join(rootDir, 'public', 'ffmpeg', 'core-mt');
copyDirFiles(coreMtSrc, coreMtDest, [
  'ffmpeg-core.js',
  'ffmpeg-core.wasm',
  'ffmpeg-core.worker.js',
]);

// Generate file:// protocol classic-script bridge payloads (only loaded when opened directly via file:// on desktop)
const umdCorePath = path.join(rootDir, 'node_modules', '@ffmpeg', 'core', 'dist', 'umd', 'ffmpeg-core.js');
const wasmPath = path.join(coreSrc, 'ffmpeg-core.wasm');
const bridgeDest = path.join(rootDir, 'public', 'ffmpeg', 'file-bridge');
fs.mkdirSync(bridgeDest, { recursive: true });

const umdBridgeOut = path.join(bridgeDest, 'ffmpeg-core-umd.js');
const umdSource = fs.readFileSync(umdCorePath, 'utf8');
fs.writeFileSync(
  umdBridgeOut,
  `window.__SONORA_FILE_CORE_JS__ = ${JSON.stringify(umdSource)};\n`,
);

const wasmBridgeOut = path.join(bridgeDest, 'ffmpeg-core-wasm.js');
const wasmMtime = fs.statSync(wasmPath).mtimeMs;
const needWasmBridge =
  !fs.existsSync(wasmBridgeOut) || fs.statSync(wasmBridgeOut).mtimeMs < wasmMtime;
if (needWasmBridge) {
  const wasmB64 = fs.readFileSync(wasmPath).toString('base64');
  fs.writeFileSync(
    wasmBridgeOut,
    `window.__SONORA_FILE_WASM_B64__ = "${wasmB64}";\n`,
  );
}

console.log('[sync-ffmpeg-assets] Synced @ffmpeg/core, @ffmpeg/core-mt, and file:// bridge assets to public/ffmpeg/');
