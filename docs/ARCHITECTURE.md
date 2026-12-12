# SONORA Technical Architecture

## Pipeline Overview

```
Local File (Browser File API)
  └─> Magic-Byte Pre-Inspector (4 KB header slice)
        └─> Web Worker (src/workers/ffmpeg.worker.ts)
              ├─ Emscripten WORKERFS Zero-Copy Mount + 4 MB Sequential Read-Ahead Cache
              ├─ FFprobe JSON Stream & Metadata Inspection
              ├─ Mode A (Stream Copy) / Mode B (Lossless PCM/FLAC/AIFF) / Mode C (Lossy)
              ├─ Output Validation (Size > 0, FFprobe Stream Check, Duration Delta, Decode Pass)
              └─ Zero-Copy ArrayBuffer Transfer -> Main Thread Blob -> Preview & Download
```

## Key Engineering Decisions

1. **Zero-Copy `WORKERFS` + 4 MB Read-Ahead Caching:**
   Standard `ffmpeg.writeFile()` duplicates the entire input video into JS memory and WASM MEMFS, causing multi-gigabyte heap amplification and OOM crashes. Mounting the `File` via `WORKERFS` avoids copying input bytes into MEMFS, while a 4 MB sequential read-ahead `WeakMap` cache layered over `WORKERFS.stream_ops.read` minimizes synchronous `FileReaderSync` Blob IPC roundtrips.
2. **Proactive Worker Recycling (`MAX_EXEC_BEFORE_RECYCLE = 40`):**
   Empirical stress testing revealed that `@ffmpeg/core@0.12.10` leaks internal slots across repeated `ffmpeg.exec()` invocations and deterministically traps at invocation ~67 (`RuntimeError: memory access out of bounds`). `FFmpegService` caches capability probes on initial boot and transparently recycles the Web Worker before 40 `exec()` operations, enabling unlimited consecutive conversions with flat memory.
3. **Genuine Capability Discovery & Safe OPUS Routing:**
   On initial boot, the worker queries `-version`, `-encoders`, `-decoders`, `-demuxers`, and `-muxers`. Formats only appear when both encoder and muxer exist in the loaded WASM core. Because `libopus` inside `@ffmpeg/core@0.12.10` traps on WASM memory access during encoding, SONORA uses FFmpeg's built-in `opus` encoder (`-c:a opus -strict -2`) and accurately discloses its stereo (2 ch) / 48 kHz behavior.
4. **GitHub Pages Safe Asset Resolution:**
   All FFmpeg ESM/WASM files are synchronized to `public/ffmpeg/` (`predev`/`prebuild`) and resolved relative to `import.meta.env.BASE_URL` and `window.location.href`. Single-threaded `@ffmpeg/core` is the default baseline (no `COOP`/`COEP` headers required on GitHub Pages); multi-threaded `@ffmpeg/core-mt` activates automatically only when `window.crossOriginIsolated` and `SharedArrayBuffer` are present.
