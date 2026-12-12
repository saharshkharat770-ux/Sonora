# SONORA Verified Media Compatibility Matrix

All combinations below were tested directly against `@ffmpeg/core@0.12.10` (`FFmpeg 5.1.4`, WebAssembly SIMD) and verified independently via `ffprobe-static` (`3.1.0`) and `ffmpeg-static` (`5.3.0`). Untested codecs or containers are not claimed as verified.

## Verified Input Containers & Embedded Codecs

| Container | Tested Embedded Codecs | Extraction Verified | Notes |
|---|---|---:|---|
| MKV (Matroska) | AAC, MP3, Opus, FLAC | Yes | Full multi-track selection verified (`0:a:0`, `0:a:1`, `0:a:2`) |
| MP4 / M4V | AAC, MP3 | Yes | Stream Copy outputs `.m4a` (`+faststart`) / `.mp3` |
| MOV | AAC | Yes | Stream Copy preserves AAC packets cleanly |
| WebM | Opus, Vorbis | Yes | Stream Copy outputs `.opus` / `.ogg` |
| AVI | PCM (`s16le`), MP3 | Yes | Stream Copy outputs `.wav` / `.mp3` |
| FLV | MP3 | Yes | Stream Copy outputs `.mp3` |
| MPEG-TS / M2TS | AAC | Yes | Mode A applies `-bsf:a aac_adtstoasc` when muxing to `.m4a` |
| MPEG / MPG | MP2 | Yes | Decoded cleanly to WAV/FLAC/MP3 |
| VOB | AC-3 | Yes | Decoded cleanly to MP3/WAV/FLAC |
| OGV | Vorbis | Yes | Stream Copy outputs `.ogg` |
| WMV / ASF | WMAv2 | Yes | Stream Copy outputs `.wma`; WAV/FLAC decode supported |
| 3GP | AAC | Yes | Decoded cleanly to MP3/WAV/FLAC |
| DV | PCM (`s16le`) | Yes | Verified on 720×480 NTSC DV stream |

## Verified Output Formats

| Format | Processing Mode | Verified Encoder & Muxer | Integrity Check Performed |
|---|---|---|---|
| **Original Audio** | Mode A (Stream Copy) | `-c:a copy` | Stream packet MD5 verified identical for MP4+AAC, MKV+MP3, WebM+Opus, AVI+PCM |
| **MP3** | Mode C (Lossy) | `libmp3lame` (`320k`, VBR `V0`, `256k`, `192k`, `128k`) | `ffprobe` codec/bitrate/rate/channels + full decode + `volumedetect` |
| **WAV** | Mode B (Lossless PCM) | `pcm_u8`, `pcm_s16le`, `pcm_s24le`, `pcm_f32le` | Exact raw PCM SHA-256 identity against source |
| **FLAC** | Mode B (Lossless) | `flac` (`compression_level` `0`, `5`, `8`) | Exact raw PCM SHA-256 identity against source |
| **AIFF** | Mode B (Lossless PCM) | `pcm_s16be`, `pcm_s24be` | Exact raw PCM SHA-256 identity against source |
| **M4A (AAC)** | Mode C (Lossy) | `aac` + `ipod` (`+faststart`) | Decodable + stream verification |
| **AAC (ADTS)** | Mode C (Lossy) | `aac` + `adts` | Decodable + stream verification |
| **OGG (Vorbis)** | Mode C (Lossy) | `libvorbis` (`-q:a 8/6/4`) | Decodable + stream verification |
| **OPUS** | Mode C (Lossy) | `opus` (`-strict -2`, max 2 ch @ 48 kHz) | Decodable + stream verification (used instead of `libopus` due to upstream WASM memory trap) |

## Verified Audio Characteristics

- **Sample Rates:** `8 kHz`, `11.025 kHz`, `16 kHz`, `22.05 kHz`, `24 kHz`, `32 kHz`, `44.1 kHz`, `48 kHz`, `88.2 kHz`, `96 kHz`, `176.4 kHz`, `192 kHz` (preserved in WAV/FLAC)
- **Bit Depths:** 8-bit (`pcm_u8`), 16-bit (`pcm_s16le`), 24-bit (`pcm_s24le`), 32-bit float (`pcm_f32le`)
- **Channel Configurations:** Mono (`1ch`), Stereo (`2ch`), `2.1` (`3ch`), `5.1` (`6ch`), `7.1` (`8ch`) preserved in FLAC; L/R stereo isolation verified (`-21.1 dB` active channel vs `-91 dB` silent channel)
- **Video Independence:** `144p`, `360p`, `720p`, `1080p`, and `4K (2160p)` inputs with identical FLAC audio produced identical PCM SHA-256 output; H.264, H.265/HEVC, VP8, VP9, and MPEG-4 video streams verified cleanly ignored (`-vn`)
