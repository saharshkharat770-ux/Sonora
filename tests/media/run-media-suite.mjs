import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  computeAudioPcmMd5,
  computeStreamPacketMd5,
  detectAudioVolumeStats,
  getHardwareEnvironment,
  getWasmCore,
  runFfmpegNative,
  runFfprobeNative,
  runWasmProbeAndExtract,
  verifyDecodableNative,
} from '../scripts/media-helpers.mjs';

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-media-suite-'));
const reportsDir = path.resolve('test-reports');
fs.mkdirSync(reportsDir, { recursive: true });

const results = [];

function recordResult(category, name, status, details = {}) {
  results.push({ category, name, status, ...details });
  const icon = status === 'PASS' ? 'PASS' : status === 'BLOCKED' ? 'BLOCKED' : 'FAIL';
  console.log(`[${icon}] [${category}] ${name}${details.reason ? ` — ${details.reason}` : ''}`);
}

async function runCase(category, name, fn) {
  try {
    const info = await fn();
    recordResult(category, name, 'PASS', info || {});
  } catch (err) {
    recordResult(category, name, 'FAIL', {
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

function generateFixture(name, args) {
  const filePath = path.join(workDir, name);
  runFfmpegNative([...args, filePath]);
  return filePath;
}

function assertOutValidAndSave(outName, bytes) {
  if (!bytes || bytes.length === 0) {
    throw new Error('Generated output is empty (0 bytes).');
  }
  const outPath = path.join(workDir, outName);
  fs.writeFileSync(outPath, bytes);
  const dec = verifyDecodableNative(outPath);
  if (!dec.ok) {
    throw new Error(`Native FFmpeg decode verification failed: ${dec.stderr}`);
  }
  const probe = runFfprobeNative(outPath);
  const audioStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
  if (!audioStream) {
    throw new Error('No audio stream found in extracted output.');
  }
  return { outPath, probe, audioStream };
}

async function main() {
  let core = await getWasmCore();
  const extractWithRecycle = async (inFile, outName, args) => {
    core = await getWasmCore();
    return runWasmProbeAndExtract(core, inFile, outName, args);
  };

  // 1. Container + Codec Compatibility Matrix (Section 3.1 & 14.10)
  const containerCases = [
    { name: 'mkv+aac -> mp3 320k', file: 'c_aac.mkv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'aac', '-b:a', '192k'], out: 'out_mkv_aac.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'mkv+mp3 -> original copy', file: 'c_mp3.mkv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=523:duration=2:sample_rate=44100', '-c:v', 'libx264', '-c:a', 'libmp3lame', '-b:a', '256k'], out: 'out_mkv_mp3.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3', verifyPacketCopy: true },
    { name: 'mkv+opus -> mp3 320k', file: 'c_opus.mkv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=659:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'libopus', '-b:a', '128k'], out: 'out_mkv_opus.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'mkv+flac -> mp3 320k', file: 'c_flac.mkv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'flac'], out: 'out_mkv_flac.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'mp4+aac -> original m4a copy', file: 'c_aac.mp4', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'aac', '-b:a', '192k'], out: 'out_mp4_aac.m4a', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-movflags', '+faststart', '-f', 'ipod', '__OUTPUT__'], expectedCodec: 'aac', verifyPacketCopy: true },
    { name: 'mp4+mp3 -> wav lossless', file: 'c_mp3.mp4', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=44100', '-c:v', 'libx264', '-c:a', 'libmp3lame', '-b:a', '192k'], out: 'out_mp4_mp3.wav', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__'], expectedCodec: 'pcm_s16le' },
    { name: 'mov+aac -> m4a', file: 'c_aac.mov', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'aac'], out: 'out_mov.m4a', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'ipod', '__OUTPUT__'], expectedCodec: 'aac' },
    { name: 'webm+opus -> opus copy', file: 'c_opus.webm', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=160x120:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libvpx', '-c:a', 'libopus'], out: 'out_webm.opus', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'opus', '__OUTPUT__'], expectedCodec: 'opus', verifyPacketCopy: true },
    { name: 'webm+vorbis -> ogg copy', file: 'c_vorbis.webm', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=160x120:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libvpx', '-c:a', 'libvorbis'], out: 'out_webm.ogg', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'ogg', '__OUTPUT__'], expectedCodec: 'vorbis' },
    { name: 'avi+pcm -> wav copy', file: 'c_pcm.avi', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'mpeg4', '-c:a', 'pcm_s16le'], out: 'out_avi_pcm.wav', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'wav', '__OUTPUT__'], expectedCodec: 'pcm_s16le', verifyPacketCopy: true },
    { name: 'avi+mp3 -> mp3 copy', file: 'c_mp3.avi', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=44100', '-c:v', 'mpeg4', '-c:a', 'libmp3lame', '-b:a', '192k'], out: 'out_avi_mp3.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'flv+mp3 -> mp3', file: 'c_mp3.flv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=44100', '-c:v', 'flv1', '-c:a', 'libmp3lame'], out: 'out_flv.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'ts+aac -> m4a with aac_adtstoasc', file: 'c_aac.ts', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'aac'], out: 'out_ts.m4a', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-bsf:a', 'aac_adtstoasc', '-f', 'ipod', '__OUTPUT__'], expectedCodec: 'aac' },
    { name: 'm2ts+aac -> mp3', file: 'c_aac.m2ts', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'aac', '-f', 'mpegts'], out: 'out_m2ts.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'mpg+mp2 -> wav', file: 'c_mp2.mpg', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=352x240:rate=29.97', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'mpeg2video', '-c:a', 'mp2'], out: 'out_mpg.wav', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__'], expectedCodec: 'pcm_s16le' },
    { name: 'vob+ac3 -> mp3', file: 'c_ac3.vob', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=720x480:rate=29.97', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'mpeg2video', '-c:a', 'ac3', '-f', 'vob'], out: 'out_vob.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '256k', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'ogv+vorbis -> ogg copy', file: 'c_vorbis.ogv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libtheora', '-c:a', 'libvorbis'], out: 'out_ogv.ogg', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'ogg', '__OUTPUT__'], expectedCodec: 'vorbis' },
    { name: 'wmv+wmav2 -> wav', file: 'c_wma.wmv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'wmv2', '-c:a', 'wmav2'], out: 'out_wmv.wav', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__'], expectedCodec: 'pcm_s16le' },
    { name: 'asf+wmav2 -> wma copy', file: 'c_wma.asf', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'wmv2', '-c:a', 'wmav2'], out: 'out_asf.wma', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'asf', '__OUTPUT__'], expectedCodec: 'wmav2' },
    { name: 'm4v+aac -> m4a', file: 'c_aac.m4v', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-c:v', 'libx264', '-c:a', 'aac', '-f', 'mp4'], out: 'out_m4v.m4a', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'copy', '-f', 'ipod', '__OUTPUT__'], expectedCodec: 'aac' },
    { name: '3gp+aac -> mp3', file: 'c_aac.3gp', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=352x288:rate=15', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=44100', '-c:v', 'mpeg4', '-c:a', 'aac'], out: 'out_3gp.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', '__OUTPUT__'], expectedCodec: 'mp3' },
    { name: 'dv+pcm -> wav', file: 'c_pcm.dv', gen: ['-f', 'lavfi', '-i', 'testsrc=duration=1:size=720x480:rate=29.97', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=48000', '-ac', '2', '-c:v', 'dvvideo', '-c:a', 'pcm_s16le', '-pix_fmt', 'yuv411p'], out: 'out_dv.wav', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__'], expectedCodec: 'pcm_s16le' },
  ];

  for (const tc of containerCases) {
    await runCase('Compatibility Matrix', tc.name, async () => {
      const inPath = generateFixture(tc.file, tc.gen);
      const res = await extractWithRecycle(inPath, tc.out, tc.args);
      if (res.exitCode !== 0) {
        throw new Error(`WASM exit ${res.exitCode}: ${res.logs.join(' | ')}`);
      }
      const { outPath, audioStream } = assertOutValidAndSave(tc.out, res.outBytes);
      if (audioStream.codec_name !== tc.expectedCodec) {
        throw new Error(`Expected codec ${tc.expectedCodec}, got ${audioStream.codec_name}`);
      }
      if (tc.verifyPacketCopy) {
        const srcMd5 = computeStreamPacketMd5(inPath);
        const dstMd5 = computeStreamPacketMd5(outPath);
        if (srcMd5 !== dstMd5) {
          throw new Error(`Stream copy packet MD5 mismatch (${srcMd5} != ${dstMd5})`);
        }
      }
      return { outputBytes: res.outBytes.length, elapsedMs: Number(res.elapsedMs.toFixed(1)) };
    });
  }

  // 2. All Enabled Output Formats & Audio Integrity (Section 14.11 & 14.12)
  const masterMkv = generateFixture('master_lossless.mkv', [
    '-f', 'lavfi', '-i', 'testsrc=duration=3:size=640x360:rate=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=48000',
    '-ac', '2', '-c:v', 'libx264', '-c:a', 'flac',
  ]);
  const masterPcmMd5 = computeAudioPcmMd5(masterMkv);

  const formatCases = [
    { name: 'MP3 320 kbps CBR', out: 'fmt_320.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', '__OUTPUT__'], codec: 'mp3', minBitrate: 300_000 },
    { name: 'MP3 VBR V0', out: 'fmt_v0.mp3', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-q:a', '0', '-write_xing', '1', '-f', 'mp3', '__OUTPUT__'], codec: 'mp3' },
    { name: 'WAV 16-bit PCM (Lossless MD5)', out: 'fmt.wav', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__'], codec: 'pcm_s16le', verifyPcmMd5: true },
    { name: 'FLAC Level 5 (Lossless MD5)', out: 'fmt.flac', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'flac', '-compression_level', '5', '-f', 'flac', '__OUTPUT__'], codec: 'flac', verifyPcmMd5: true },
    { name: 'AIFF 16-bit PCM (Lossless MD5)', out: 'fmt.aiff', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16be', '-f', 'aiff', '__OUTPUT__'], codec: 'pcm_s16be', verifyPcmMd5: true },
    { name: 'M4A AAC 256 kbps', out: 'fmt.m4a', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-f', 'ipod', '__OUTPUT__'], codec: 'aac' },
    { name: 'AAC ADTS 256 kbps', out: 'fmt.aac', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'aac', '-b:a', '256k', '-f', 'adts', '__OUTPUT__'], codec: 'aac' },
    { name: 'OGG Vorbis q8', out: 'fmt.ogg', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libvorbis', '-q:a', '8', '-f', 'ogg', '__OUTPUT__'], codec: 'vorbis' },
    { name: 'OPUS 192 kbps', out: 'fmt.opus', args: ['-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'opus', '-strict', '-2', '-b:a', '192k', '-f', 'opus', '__OUTPUT__'], codec: 'opus' },
  ];

  for (const fc of formatCases) {
    await runCase('Output Formats & Integrity', fc.name, async () => {
      const res = await extractWithRecycle(masterMkv, fc.out, fc.args);
      if (res.exitCode !== 0) throw new Error(`Exit ${res.exitCode}`);
      const { outPath, audioStream } = assertOutValidAndSave(fc.out, res.outBytes);
      if (audioStream.codec_name !== fc.codec) {
        throw new Error(`Expected ${fc.codec}, got ${audioStream.codec_name}`);
      }
      if (fc.minBitrate && Number(audioStream.bit_rate) < fc.minBitrate) {
        throw new Error(`Bitrate too low: ${audioStream.bit_rate}`);
      }
      if (fc.verifyPcmMd5) {
        const outMd5 = computeAudioPcmMd5(outPath);
        if (outMd5 !== masterPcmMd5) {
          throw new Error(`Lossless PCM mismatch (${outMd5} != ${masterPcmMd5})`);
        }
      }
      const vol = detectAudioVolumeStats(outPath);
      if (vol.meanDb === null || vol.meanDb < -80) {
        throw new Error(`Audio output unexpectedly silent: mean_volume=${vol.meanDb}`);
      }
      return { outputBytes: res.outBytes.length, meanDb: vol.meanDb };
    });
  }

  // 3. Resolution Independence Verification (144p, 360p, 720p, 1080p, 2160p -> identical audio!) (Section 14.4)
  await runCase('Resolution Independence', '144p vs 360p vs 720p vs 1080p vs 4K produce identical PCM MD5', async () => {
    const resolutions = [
      { label: '144p', size: '256x144' },
      { label: '360p', size: '640x360' },
      { label: '720p', size: '1280x720' },
      { label: '1080p', size: '1920x1080' },
      { label: '2160p', size: '3840x2160' },
    ];
    const hashes = [];
    for (const r of resolutions) {
      const vid = generateFixture(`res_${r.label}.mkv`, [
        '-f', 'lavfi', '-i', `testsrc=duration=1:size=${r.size}:rate=24`,
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=48000',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'flac',
      ]);
      const res = await extractWithRecycle(vid, `res_${r.label}.wav`, [
        '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__',
      ]);
      const { outPath } = assertOutValidAndSave(`res_${r.label}.wav`, res.outBytes);
      hashes.push({ label: r.label, md5: computeAudioPcmMd5(outPath) });
    }
    const unique = new Set(hashes.map((h) => h.md5));
    if (unique.size !== 1) {
      throw new Error(`Audio differed across video resolutions: ${JSON.stringify(hashes)}`);
    }
    return { pcmMd5: hashes[0].md5, resolutionsTested: resolutions.length };
  });

  // 4. Video Codec Variety (H.264, H.265/HEVC, VP8, VP9, MPEG-4) (Section 14.4)
  for (const vc of [
    { name: 'H.264', ext: 'mp4', vcodec: 'libx264', extra: ['-preset', 'ultrafast'] },
    { name: 'H.265 / HEVC', ext: 'mkv', vcodec: 'libx265', extra: ['-preset', 'ultrafast'] },
    { name: 'VP8', ext: 'webm', vcodec: 'libvpx', extra: [] },
    { name: 'VP9', ext: 'webm', vcodec: 'libvpx-vp9', extra: ['-deadline', 'realtime'] },
    { name: 'MPEG-4', ext: 'avi', vcodec: 'mpeg4', extra: [] },
  ]) {
    await runCase('Video Codecs', `${vc.name} video stream ignored cleanly`, async () => {
      const vid = generateFixture(`vc_${vc.vcodec}.${vc.ext}`, [
        '-f', 'lavfi', '-i', 'testsrc=duration=1:size=320x240:rate=24',
        '-f', 'lavfi', '-i', 'sine=frequency=500:duration=1:sample_rate=48000',
        '-c:v', vc.vcodec, ...vc.extra, '-c:a', vc.ext === 'webm' ? 'libopus' : 'aac',
      ]);
      const res = await extractWithRecycle(vid, `vc_${vc.vcodec}.mp3`, [
        '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', '__OUTPUT__',
      ]);
      if (res.exitCode !== 0) throw new Error(`Exit ${res.exitCode}`);
      assertOutValidAndSave(`vc_${vc.vcodec}.mp3`, res.outBytes);
      return { bytes: res.outBytes.length };
    });
  }

  // 5. Multi-Audio-Stream Selection Verification (Section 14.13)
  await runCase('Multi-Audio Track', 'Extracts exact Track 2 (Hindi) and Track 3 (5.1 Surround) independently', async () => {
    const multiMkv = generateFixture('multi_track.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000',
      '-f', 'lavfi', '-i', 'sine=frequency=1000:duration=2:sample_rate=44100',
      '-f', 'lavfi', '-i', 'anoisesrc=duration=2:sample_rate=48000:color=pink',
      '-filter_complex', '[3:a]pan=5.1|c0=c0|c1=c0|c2=c0|c3=c0|c4=c0|c5=c0[a51]',
      '-map', '0:v:0', '-map', '1:a:0', '-map', '2:a:0', '-map', '[a51]',
      '-c:v', 'libx264', '-c:a:0', 'aac', '-c:a:1', 'libmp3lame', '-c:a:2', 'flac',
      '-metadata:s:a:0', 'language=eng', '-disposition:a:0', 'default',
      '-metadata:s:a:1', 'language=hin', '-disposition:a:1', '0',
      '-metadata:s:a:2', 'language=jpn', '-disposition:a:2', '0',
    ]);

    const t1Res = await extractWithRecycle(multiMkv, 'track1.wav', [
      '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__',
    ]);
    const t2Res = await extractWithRecycle(multiMkv, 'track2.wav', [
      '-i', '__INPUT__', '-map', '0:a:1', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__',
    ]);
    const t3Res = await extractWithRecycle(multiMkv, 'track3.flac', [
      '-i', '__INPUT__', '-map', '0:a:2', '-vn', '-c:a', 'flac', '-f', 'flac', '__OUTPUT__',
    ]);

    const p1 = assertOutValidAndSave('track1.wav', t1Res.outBytes);
    const p2 = assertOutValidAndSave('track2.wav', t2Res.outBytes);
    const p3 = assertOutValidAndSave('track3.flac', t3Res.outBytes);

    if (computeAudioPcmMd5(p1.outPath) === computeAudioPcmMd5(p2.outPath)) {
      throw new Error('Track 1 and Track 2 outputs were identical!');
    }
    if (Number(p2.audioStream.sample_rate) !== 44100) {
      throw new Error(`Expected Track 2 sample rate 44100, got ${p2.audioStream.sample_rate}`);
    }
    if (p3.audioStream.channels !== 6) {
      throw new Error(`Expected Track 3 6 channels (5.1), got ${p3.audioStream.channels}`);
    }
    return { tracksVerified: 3 };
  });

  // 6. Sample Rates, Bit Depths, Channels & Audio Signal Types (Section 14.5 - 14.9)
  const sampleRates = [8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000, 88200, 96000, 176400, 192000];
  for (const sr of sampleRates) {
    await runCase('Sample Rates', `${sr} Hz preserved in WAV`, async () => {
      const f = generateFixture(`sr_${sr}.mkv`, [
        '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
        '-f', 'lavfi', '-i', `sine=frequency=440:duration=1:sample_rate=${sr}`,
        '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'pcm_s16le',
      ]);
      const res = await extractWithRecycle(f, `sr_${sr}.wav`, [
        '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__',
      ]);
      const { audioStream } = assertOutValidAndSave(`sr_${sr}.wav`, res.outBytes);
      if (Number(audioStream.sample_rate) !== sr) {
        throw new Error(`Sample rate altered: expected ${sr}, got ${audioStream.sample_rate}`);
      }
      return { sampleRate: sr };
    });
  }

  for (const bd of [
    { name: '8-bit PCM', codec: 'pcm_u8', expectedBits: 8 },
    { name: '16-bit PCM', codec: 'pcm_s16le', expectedBits: 16 },
    { name: '24-bit PCM', codec: 'pcm_s24le', expectedBits: 24 },
    { name: '32-bit Float PCM', codec: 'pcm_f32le', expectedBits: 32 },
  ]) {
    await runCase('Bit Depths', `${bd.name} preserved in WAV`, async () => {
      const f = generateFixture(`bd_${bd.codec}.mkv`, [
        '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=48000',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', bd.codec,
      ]);
      const res = await extractWithRecycle(f, `bd_${bd.codec}.wav`, [
        '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', bd.codec, '-f', 'wav', '__OUTPUT__',
      ]);
      const { audioStream } = assertOutValidAndSave(`bd_${bd.codec}.wav`, res.outBytes);
      if (audioStream.codec_name !== bd.codec) {
        throw new Error(`Expected ${bd.codec}, got ${audioStream.codec_name}`);
      }
      return { codec: bd.codec };
    });
  }

  for (const ch of [
    { name: 'Mono (1ch)', layout: 'mono', count: 1 },
    { name: 'Stereo (2ch)', layout: 'stereo', count: 2 },
    { name: '2.1 (3ch)', layout: '2.1', count: 3 },
    { name: '5.1 Surround (6ch)', layout: '5.1', count: 6 },
    { name: '7.1 Surround (8ch)', layout: '7.1', count: 8 },
  ]) {
    await runCase('Channel Layouts', `${ch.name} preserved in FLAC`, async () => {
      const f = generateFixture(`ch_${ch.count}.mkv`, [
        '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
        '-f', 'lavfi', '-i', `anoisesrc=duration=1:sample_rate=48000:color=white`,
        '-filter_complex', `[1:a]aformat=channel_layouts=${ch.layout}[aout]`,
        '-map', '0:v:0', '-map', '[aout]',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'flac',
      ]);
      const res = await extractWithRecycle(f, `ch_${ch.count}.flac`, [
        '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'flac', '-f', 'flac', '__OUTPUT__',
      ]);
      const { audioStream } = assertOutValidAndSave(`ch_${ch.count}.flac`, res.outBytes);
      if (audioStream.channels !== ch.count) {
        throw new Error(`Expected ${ch.count} channels, got ${audioStream.channels}`);
      }
      return { channels: audioStream.channels };
    });
  }

  // Distinct L/R Stereo channel isolation test (Section 14.9)
  await runCase('Audio Signal Types', 'Distinct L/R stereo channels remain isolated (no mono collapse)', async () => {
    const lrFile = generateFixture('lr_isolated.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=2:size=160x120:rate=15',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=2',
      '-filter_complex', '[1:a][2:a]amerge=inputs=2[stereo]',
      '-map', '0:v:0', '-map', '[stereo]', '-c:v', 'libx264', '-c:a', 'flac',
    ]);
    const res = await extractWithRecycle(lrFile, 'lr_out.wav', [
      '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-f', 'wav', '__OUTPUT__',
    ]);
    const { outPath } = assertOutValidAndSave('lr_out.wav', res.outBytes);
    const leftFile = path.join(workDir, 'lr_left.wav');
    const rightFile = path.join(workDir, 'lr_right.wav');
    runFfmpegNative(['-i', outPath, '-af', 'pan=mono|c0=c0', leftFile]);
    runFfmpegNative(['-i', outPath, '-af', 'pan=mono|c0=c1', rightFile]);
    const leftVol = detectAudioVolumeStats(leftFile);
    const rightVol = detectAudioVolumeStats(rightFile);
    if ((leftVol.meanDb ?? -99) < -30 || (rightVol.meanDb ?? 0) > -60) {
      throw new Error(`Channel bleed detected: L=${leftVol.meanDb}dB R=${rightVol.meanDb}dB`);
    }
    return { leftMeanDb: leftVol.meanDb, rightMeanDb: rightVol.meanDb };
  });

  // 7. Unusual Files & Deliberate Failures (Section 3.4 & 14.14)
  await runCase('Unusual Files', 'Missing extension + Unicode + spaces extracted cleanly', async () => {
    const src = generateFixture('temp_src.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=48000',
      '-c:v', 'libx264', '-c:a', 'aac',
    ]);
    const weirdPath = path.join(workDir, 'Café 音楽 Video NoExt');
    fs.copyFileSync(src, weirdPath);
    const res = await extractWithRecycle(weirdPath, 'unicode_out.mp3', [
      '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', '__OUTPUT__',
    ]);
    assertOutValidAndSave('unicode_out.mp3', res.outBytes);
    return { bytes: res.outBytes.length };
  });

  await runCase('Deliberate Failures', 'No-audio MP4 has 0 audio streams cleanly detected', async () => {
    const silentMp4 = generateFixture('no_audio.mp4', [
      '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15', '-an', '-c:v', 'libx264',
    ]);
    const res = await extractWithRecycle(silentMp4, 'no_audio.mp3', [
      '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-f', 'mp3', '__OUTPUT__',
    ]);
    const audioStreams = (res.probeJson?.streams || []).filter((s) => s.codec_type === 'audio');
    if (audioStreams.length !== 0 || res.exitCode === 0) {
      throw new Error('Expected failure on video with no audio stream');
    }
    return { probeStreams: res.probeJson?.streams?.length || 0, exitCode: res.exitCode };
  });

  await runCase('Deliberate Failures', 'Corrupted / random binary fails safely without crash', async () => {
    const junkPath = path.join(workDir, 'corrupted.mkv');
    fs.writeFileSync(junkPath, Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 73) % 256)));
    const res = await extractWithRecycle(junkPath, 'bad.mp3', [
      '-i', '__INPUT__', '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-f', 'mp3', '__OUTPUT__',
    ]);
    if (res.exitCode === 0 || (res.outBytes && res.outBytes.length > 0)) {
      throw new Error('Corrupted binary unexpectedly produced output');
    }
    return { exitCode: res.exitCode };
  });

  const summary = {
    generatedAt: new Date().toISOString(),
    hardware: getHardwareEnvironment(),
    total: results.length,
    passed: results.filter((r) => r.status === 'PASS').length,
    failed: results.filter((r) => r.status === 'FAIL').length,
    blocked: results.filter((r) => r.status === 'BLOCKED').length,
    results,
  };

  fs.writeFileSync(path.join(reportsDir, 'media-suite.json'), JSON.stringify(summary, null, 2));
  fs.rmSync(workDir, { recursive: true, force: true });

  console.log(`\nMedia Suite Summary: ${summary.passed}/${summary.total} passed, ${summary.failed} failed.`);
  if (summary.failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
