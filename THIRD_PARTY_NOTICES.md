# Third-Party Notices & Open-Source Licenses

SONORA runs 100% client-side in the browser and bundles the following open-source libraries and WebAssembly media components:

## Media Processing Core (Bundled in `dist/ffmpeg/`)

1. **@ffmpeg/core** (`0.12.10`) & **@ffmpeg/core-mt** (`0.12.10`)
   - **License:** GPL-2.0-or-later
   - **Source / Upstream:** https://github.com/ffmpegwasm/ffmpeg.wasm
   - **Underlying Media Engine:** FFmpeg 5.1.4 (built with Emscripten 3.1.40) including libmp3lame, libvorbis, libopus, libvpx, libx264, libx265, libtheora, libwebp, libass, libfreetype, libfribidi, libzimg, and zlib.
   - **Obligation:** Distribution of the compiled FFmpeg WebAssembly binaries is governed by GPL-2.0-or-later; source code for FFmpeg.wasm is publicly available at https://github.com/ffmpegwasm/ffmpeg.wasm and FFmpeg source at https://ffmpeg.org/.

2. **@ffmpeg/ffmpeg** (`0.12.15`) & **@ffmpeg/util** (`0.12.2`)
   - **License:** MIT
   - **Source:** https://github.com/ffmpegwasm/ffmpeg.wasm

## Frontend & Runtime Dependencies

3. **React & React DOM** (`19.x`) — MIT License (https://react.dev)
4. **Framer Motion** (`12.43.0`) — MIT License (https://github.com/motiondivision/motion)
5. **Lucide React** (`1.91.0`) — ISC License (https://lucide.dev)
6. **JSZip** (`3.10.2`) — MIT OR GPL-3.0-or-later (https://github.com/Stuk/jszip)
7. **Self-Hosted Fonts (`@fontsource/inter`, `@fontsource/plus-jakarta-sans`, `@fontsource/jetbrains-mono`)** — SIL Open Font License 1.1 (OFL-1.1)

## Development & Verification Tooling (Not Bundled in Production Output)

- **Vite**, **Tailwind CSS**, **Vitest**, **TypeScript**, **Playwright**, **ESLint** — MIT / Apache-2.0 licenses.
- **ffmpeg-static** (`5.3.0`) & **ffprobe-static** (`3.1.0`) — used solely as local/CI test fixture generators and independent output verifiers; never shipped inside the browser bundle.
