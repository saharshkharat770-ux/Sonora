# SONORA Performance & Stress Benchmarks

All benchmarks below were measured directly inside headless Google Chrome (`158.0.8127.108`) against the production Vite build using `@ffmpeg/core@0.12.10` (single-threaded WebAssembly with `-msimd128`) and 4 MB `WORKERFS` sequential read-ahead caching.

## Reference Hardware Environment

- **CPU:** Intel(R) Core(TM) 7 240H (10 cores / 16 logical processors)
- **Memory:** 23.64 GB RAM
- **OS:** Windows (`win32 10.0.26300`, `x64`)
- **Homepage Initial Load:** `692.8 ms`

## Stream Copy Throughput (Mode A — Target: 150 MB/s)

| Category | Input Size | Status | In-Worker Metric | End-to-End UI Roundtrip | JS Heap Used |
|---|---:|---|---:|---:|---:|
| 10 MB | 9.30 MB | PASS | 210 MB/s (44 ms) | 174.0 ms (53.42 MB/s) | 5.83 MB |
| 50 MB | 46.47 MB | PASS | 654 MB/s (71 ms) | 230.8 ms (201.36 MB/s) | 8.53 MB |
| 100 MB | 102.24 MB | PASS | 779 MB/s (131 ms) | 242.5 ms (421.62 MB/s) | 14.08 MB |
| 250 MB | 250.96 MB | PASS | 903 MB/s (278 ms) | 851.2 ms (294.83 MB/s) | 8.28 MB |
| 500 MB | 501.91 MB | PASS | 914 MB/s (549 ms) | 843.9 ms (594.75 MB/s) | 9.85 MB |
| 1 GB | 1022.41 MB | PASS | 877 MB/s (1.17 s) | 1367.7 ms (747.54 MB/s) | 9.83 MB |
| 2 GB | 2044.82 MB | PASS | 862 MB/s (2.37 s) | 2897.4 ms (705.74 MB/s) | — |

## MP3 320 kbps Re-encoding Throughput (Mode C — `libmp3lame`)

| Input Size | Audio Duration | Status | Processing Metric | UI Roundtrip | JS Heap Used |
|---|---:|---|---:|---:|---:|
| 9.30 MB | 2.04 s | PASS | 65 ms (31.5x real-time) | 120.4 ms | 7.26 MB |
| 46.47 MB | 10.18 s | PASS | 130 ms (78.5x real-time) | 236.2 ms | 9.34 MB |
| 102.24 MB | 22.32 s | PASS | 255 ms (87.7x real-time) | 360.3 ms | 13.60 MB |

## Download / File-Write Throughput (Target: ~100 MB/s)

- **69.58 MB Uncompressed 16-bit WAV Extraction Download (Chrome):** `239.9 ms` -> **`290.01 MB/s`**
- **8.17 MB Stream-Copied M4A from 2 GB Video (Chrome):** `68.1 ms` -> **`119.99 MB/s`**
- *(Note: Smaller outputs such as 38.8 KB M4A reflect ~50–80 ms browser/Playwright download-initiation IPC overhead rather than raw memory-to-disk bandwidth.)*

## Long-Duration & Memory Stability Benchmarks

- **Durations Verified (5s, 30s, 3 min, 15 min, 60 min):** All 5 passed decodability & duration parity (`6.33 s` total elapsed for 1-hour audio extraction).
- **50 Consecutive Mixed-Format Conversions (Chrome CDP `JSHeapUsedSize`):**
  - Iter #1: `8.19 MB` -> Iter #5: `17.97 MB` -> Iter #10: `29.72 MB` -> Iter #20: `8.44 MB` -> Iter #30: `10.81 MB` -> Iter #40: `9.19 MB` -> Iter #50: `6.26 MB` (`0` failures).
- **10-File Sequential Batch Queue:** `10/10` completed in `279.7 ms`.
