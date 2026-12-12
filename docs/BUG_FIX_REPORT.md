# SONORA Bug Discovery, Root-Cause Analysis & Regression Report

Every defect below was discovered by SONORA's automated test suites (`Vitest`, `@ffmpeg/core` media matrix, Playwright E2E, and Chrome stress testing), diagnosed to its root cause, fixed, and re-verified across the full suite.

## BUG-001 (Critical): `libopus` WASM Memory Trap (`memory access out of bounds`)
- **Discovery:** `tests/media/run-media-suite.mjs` crashed at `OPUS 192 kbps` (`exit` threw `RuntimeError: memory access out of bounds`), poisoning subsequent WASM calls.
- **Root Cause:** Isolated reproduction confirmed `@ffmpeg/core@0.12.10`'s `libopus` encoder (compiled with Emscripten 3.1.40 `-O3 -msimd128`) deterministically traps on encode regardless of sample format (`s16` vs `flt`) or muxer (`opus` vs `ogg`).
- **Fix:** Switched OPUS encoding in [audioExtraction.ts](../src/services/audioExtraction.ts) and [formatCapabilities.ts](../src/utils/formatCapabilities.ts) to FFmpeg's built-in `opus` encoder (`-c:a opus -strict -2`), accurately updated `maxChannels: 2` and transparency notices, and added WASM trap worker cleanup in [ffmpegService.ts](../src/services/ffmpegService.ts).
- **Retest:** Verified decodable via native `ffprobe-static`/`ffmpeg-static` and Playwright Chrome E2E (`TEST 3`).

## BUG-002 (Critical): `@ffmpeg/core@0.12.10` Deterministic Trap After ~67 `exec()` Calls
- **Discovery:** 63-case media suite trapped at case #61 (`memory access out of bounds`).
- **Root Cause:** Isolated Node loop (`70` iterations of `exec()` vs `ffprobe()`) proved `ffprobe()` passed `80/80` while `ffmpeg.exec()` deterministically trapped on call **#67** with flat 32 MB `HEAPU8`, caused by upstream Emscripten FFmpeg internal table/allocation exhaustion across repeated `main()` calls.
- **Fix:** Implemented proactive worker recycling in [ffmpegService.ts](../src/services/ffmpegService.ts) (`MAX_EXEC_BEFORE_RECYCLE = 40`) while caching initial capability probes in memory (`cachedCapabilities`) so recycled workers reboot cleanly in milliseconds with zero capability re-probing overhead.
- **Retest:** Verified across `63/63` media matrix cases and `50/50` consecutive Chrome extractions with flat `JSHeapUsed`.

## BUG-003 (High): Capability Parser Missed `-demuxers` and `-muxers`
- **Discovery:** Playwright `TEST 2` (`MKV -> MP3`) timed out waiting for `format-option-mp3` even though `format-selector` was visible.
- **Root Cause:** `parseCodecTableNames` in [ffmpeg.worker.ts](../src/workers/ffmpeg.worker.ts) searched for `'------'` (used by `-encoders`/`-decoders`), whereas FFmpeg `-demuxers`/`-muxers` emit `'--'` and place `E` at column 2 (`'  E mp3'`). Thus `capabilities.muxers` resolved to `[]`, causing `getAvailableOutputFormats()` to hide all non-Original formats.
- **Fix:** Updated header separator matching to `/^\s*-{2,}\s*$/` and demuxer/muxer row regex to `/^\s{1,2}[DE]{1,2}\s+([^\s,]+(?:,[^\s]+)*)/`.
- **Retest:** Verified all 9 output formats appear and function in Desktop & Mobile Chrome E2E.

## BUG-004 (Medium): `Convert Another Video` State Carryover & Loose Error Classification
- **Discovery:** Post-conversion runs retained previous `settings.format`, and replacing a 0-byte file with a 10-byte corrupt MKV kept `"Empty File"` when FFprobe stderr mentioned `"empty"`.
- **Root Cause:** `removeSelectedFile()` in [useAudioExtraction.ts](../src/hooks/useAudioExtraction.ts) did not reset `settings`; `toSonoraError()` in [mediaAnalysis.ts](../src/services/mediaAnalysis.ts) checked `lower.includes('empty')` before `INVALID_MEDIA`.
- **Fix:** Reset `settings` cleanly via `createDefaultSettings()` on file removal/reset and restricted `EMPTY_FILE` string fallback to explicit `0 bytes` wording.
- **Retest:** Verified in `mediaAnalysis.test.ts` and Playwright `TEST 4`.

## BUG-005 (Medium): Premature `Download All (ZIP)` Visibility While Batch Still Running
- **Discovery:** 10-file batch stress test observed `batch-zip-btn` appear after 2 files completed while 8 items remained queued.
- **Root Cause:** [BatchQueuePanel.tsx](../src/components/BatchQueuePanel.tsx) rendered `Download All (ZIP)` whenever `completedCount > 1` without checking `!isRunning`.
- **Fix:** Gated `Download All (ZIP)` behind `completedCount > 1 && !isRunning`.
- **Retest:** Verified in `10/10` sequential batch stress test and Playwright `TEST 5`.
