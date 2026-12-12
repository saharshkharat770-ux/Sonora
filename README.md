# SONORA

**Every sound, beautifully extracted.**

SONORA is a client-side, privacy-preserving video-to-audio extraction web application built with React, TypeScript, Vite, Tailwind CSS, Web Workers, and FFmpeg.wasm. All media inspection, demuxing, extraction, encoding, validation, and preview happen locally in your browser — with zero uploads to external conversion servers, zero accounts, zero paywalls, and zero usage limits.

## Core Capabilities

- **Browser-Based Processing (`DEVICE -> BROWSER -> FFMPEG.WASM -> AUDIO OUTPUT -> DOWNLOAD`):** Uses Emscripten `WORKERFS` with a 4 MB sequential read-ahead buffer inside a dedicated module Web Worker so large video inputs stream lazily without full-file RAM duplication.
- **Content-Based Media Inspection:** Inspects container magic bytes and `ffprobe` streams inside WASM rather than trusting file extensions alone, supporting files with missing/unusual extensions, spaces, and Unicode characters.
- **Three Transparent Audio Modes:**
  - **Mode A — Original Stream Copy (`-c:a copy`):** Preserves original encoded AAC, MP3, Opus, Vorbis, FLAC, ALAC, PCM, AC-3, E-AC-3, WMA, or MKA streams verbatim without re-encoding.
  - **Mode B — Lossless Conversion:** Converts cleanly into PCM WAV (`pcm_u8` / `pcm_s16le` / `pcm_s24le` / `pcm_f32le`), FLAC (`0`–`8`), or AIFF (`pcm_s16be` / `pcm_s24be`) while preserving source sample rate and channel configuration without applying automatic EQ, normalization, or filters.
  - **Mode C — High-Quality Lossy Conversion:** Encodes MP3 (`libmp3lame` up to 320 kbps CBR and VBR V0), M4A / AAC (`aac`), OGG (`libvorbis`), and OPUS (FFmpeg built-in `opus` encoder). Only formats whose compiled encoder and muxer are verified in the loaded WASM core appear in the UI.
- **Multi-Track Selection & Sequential Batch Queue:** Lists all audio tracks with language/codec/sample-rate/channel metadata, processes batch queues sequentially to prevent OOM, and bundles multi-file exports into a client-side ZIP (`JSZip`).
- **Output Validation & Inline Preview:** Every extracted output undergoes non-zero size, FFprobe stream inspection, duration verification, and decode checking before presentation, followed by inline `<audio>` playback (with an optional local WAV preview decoder for exotic codecs like AC-3/WMA/AIFF).

## Project Structure

```
src/
  components/   # UI components (Navbar, Hero, UploadZone, SelectedFile, AudioTrackSelector, FormatSelector, QualitySelector, ProcessingPanel, AudioPlayer, DownloadPanel, BatchQueuePanel, SessionHistoryPanel, InfoSections, Footer)
  hooks/        # useFFmpeg, useFileSelection, useAudioExtraction
  services/     # ffmpegService, mediaAnalysis, audioExtraction, downloadService
  utils/        # formatFileSize, formatDuration, filenameUtils, fileValidation, formatCapabilities
  workers/      # ffmpeg.worker.ts & workerProtocol.ts
  types/        # media.ts & conversion.ts
scripts/        # sync-ffmpeg-assets.mjs (bundles @ffmpeg/core & @ffmpeg/core-mt locally)
tests/          # unit/, integration/, media/, performance/, stress/, compatibility/, e2e/, scripts/
test-reports/   # Generated JSON & HTML test and benchmark reports
```

## Local Development & Verification

### Prerequisites
- Node.js 20+ (tested on Node 24.17) and npm
- Google Chrome or Playwright Chromium for browser E2E, performance, and stress suites

### Opening Directly on Your PC
- Double-click **`index.html`** or **`dist/index.html`** in File Explorer (opens SONORA offline using the universal bundle and `file://` Web Worker bridge), **or**
- Double-click **`Open SONORA.bat`** to start the local Vite preview server at `http://127.0.0.1:4173`.

### Setup & Run
```bash
npm install
npm run dev
```

`postinstall`, `predev`, and `prebuild` automatically copy `@ffmpeg/core` and `@ffmpeg/core-mt` ESM/WASM binaries into `public/ffmpeg/` so no external CDN is required.

### Quality & Testing Commands
```bash
npm run typecheck    # Strict TypeScript validation
npm run lint         # ESLint across src/ and tests/
npm run test:unit    # Vitest unit & React Testing Library integration tests
npm run test:media   # 63-case FFmpeg.wasm compatibility & PCM/packet integrity suite
npm run build        # Production build to dist/
npm run test:e2e     # Playwright real-browser desktop & mobile verification
npm run test:perf    # Multi-size Chrome throughput & download benchmarks (10 MB – 2 GB)
npm run test:stress  # Long-duration, 50-run memory stability & 10-file batch tests
npm run test:all     # Aggregate JSON & HTML reports into test-reports/
```

## GitHub Pages Deployment

1. Push this repository to GitHub with `main` as the default branch.
2. In your GitHub repository settings, go to **Settings -> Pages** and set **Source** to **GitHub Actions**.
3. On every push to `main`, [ci-deploy.yml](.github/workflows/ci-deploy.yml) runs `typecheck`, `lint`, `test:unit`, `test:media`, subpath production build (`VITE_BASE_PATH`), and Playwright E2E tests before deploying `dist/` to GitHub Pages.
   - If any release-blocking check fails, deployment is aborted automatically.
   - Single-threaded `@ffmpeg/core` runs by default without requiring COOP/COEP headers on GitHub Pages; multi-threaded `@ffmpeg/core-mt` activates automatically only when `window.crossOriginIsolated` and `SharedArrayBuffer` are both available.

## Known Limitations & Browser Constraints

- **32-bit WebAssembly Memory Ceiling:** Browser WASM uses a 32-bit address space (~2–4 GB cap). `WORKERFS` streams input files lazily from disk without loading the entire source video into memory, so large inputs work well for Stream Copy and compressed outputs; however, very long uncompressed WAV/AIFF outputs must fit in browser memory for Blob assembly.
- **Single-Thread Baseline on GitHub Pages:** Because GitHub Pages does not serve arbitrary `COOP`/`COEP` headers, browsers default to single-threaded WASM SIMD execution. Actual processing throughput varies with CPU single-core performance, storage speed, and codec complexity.
- **OPUS Encoder Choice:** `@ffmpeg/core@0.12.10`'s compiled `libopus` encoder traps with `memory access out of bounds`; SONORA uses FFmpeg's built-in `opus` encoder (`-c:a opus -strict -2`), which supports up to 2 channels (stereo) at 48 kHz cleanly.

## License & Third-Party Notices

Licensed under `GPL-2.0-or-later` due to bundling `@ffmpeg/core` (`0.12.10`). See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
