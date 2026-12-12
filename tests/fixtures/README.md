# SONORA Media Fixtures

Fixtures are generated deterministically on demand by the automated media, performance, stress, and E2E suites using `ffmpeg-static` (`5.3.0`) and verified independently with `ffprobe-static` (`3.1.0`) and `ffmpeg-static`.

This keeps the source repository clean without committing large binary video assets while guaranteeing real encoded audio/video containers (MKV, MP4, MOV, AVI, WebM, FLV, WMV, ASF, TS, M2TS, MPG, VOB, OGV, M4V, 3GP, DV), multi-track streams, sample rates (`8 kHz`–`192 kHz`), bit depths (`8`/`16`/`24`/`32f`), channel configurations (`1`–`8 ch`), and scaled stress payloads (`10 MB`–`2 GB`).
