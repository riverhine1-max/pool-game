// Loads the recorded sounds and the two music tracks. In the dev server they are fetched from
// assets/audio; in the single-file build they are embedded (globalThis.__EP_AUDIO, base64) so playback
// never depends on a network request.

export const SFX_FILES = [
  'cue_0', 'cue_1', 'cue_2', 'cue_3', 'cue_4',
  'ball_0', 'ball_1', 'ball_2',
  'break_0', 'pocket_0', 'pocket_1', 'pocket_2',
  'explosion', 'ghost', 'rewind', 'thump', 'ui_confirm', 'ui_back',
];

function b64(str) { const bin = atob(str), n = bin.length, out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = bin.charCodeAt(i); return out.buffer; }

async function bytes(file, ext) {
  const key = `${file}.${ext}`, emb = globalThis.__EP_AUDIO;
  if (emb && emb[key]) return b64(emb[key]);
  const res = await fetch(new URL(`../../assets/audio/${key}`, import.meta.url));
  if (!res.ok) throw new Error(`missing ${key}`);
  return res.arrayBuffer();
}
const decode = (ctx, ab) => new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });

export async function loadSamples(ctx) {
  const out = {};
  await Promise.all(SFX_FILES.map(async (n) => { try { out[n] = await decode(ctx, await bytes(n, 'wav')); } catch { /* that sound falls back to a generated one */ } }));
  return out;
}
export async function loadMusic(ctx, file) { return decode(ctx, await bytes(file, 'mp3')); }
