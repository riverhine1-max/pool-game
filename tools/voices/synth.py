import wave, json, subprocess, os, base64, sys
from piper import PiperVoice, SynthesisConfig
V = 'voices/'
CFG = {   # model, speaker, length_scale (higher = slower), noise_scale, pitch factor applied after (1 = unchanged; <1 deeper)
  'narrator': ('en_GB-cori-medium', None, 1.06, 0.6, 1.0),
  'r0': ('en_US-libritts_r-medium', 117, 1.55, 0.62, 0.96),     # Pete: older, slower
  'r1': ('kristin', None, 0.97, 0.667, 1.0),                    # Lucy: confident, quick
  'r2': ('en_US-libritts_r-medium', 342, 1.4, 0.6, 0.94),      # Vince: low and gravelly
  'r3': ('en_GB-alba-medium', None, 0.98, 0.667, 1.0),          # Mina
  'r4': ('en_US-libritts_r-medium', 405, 1.32, 0.55, 1.0),       # Hart: measured
  'r5': ('en_US-libritts_r-medium', 153, 1.3, 0.6, 1.02),       # Sofia
  'r6': ('en_US-joe-medium', None, 1.2, 0.55, 0.9),             # Voss: slow, deep
}
NAME = {'kristin': 'en_US-kristin-medium'}
cache = {}
def load(m):
    m = NAME.get(m, m)
    if m not in cache: cache[m] = PiperVoice.load(V + m + '.onnx')
    return cache[m]
clips = json.load(open('clips.json')); os.makedirs('out', exist_ok=True)
only = sys.argv[1:]
for c in clips:
    if only and c['id'] not in only: continue
    m, sid, ls, ns, pf = CFG[c['voice']]
    v = load(m); wav = f"out/{c['id']}.wav"
    with wave.open(wav, 'wb') as w:
        kw = dict(length_scale=ls, noise_scale=ns); 
        if sid is not None: kw['speaker_id'] = sid
        v.synthesize_wav(c['text'], w, syn_config=SynthesisConfig(**kw))
    sr = 22050
    af = ('silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,'
          + (f'asetrate={int(sr*pf)},aresample={sr},atempo={1/pf:.4f},' if pf != 1.0 else '')
          + 'loudnorm=I=-17:TP=-2:LRA=7,apad=pad_dur=0.12')
    subprocess.run(['ffmpeg','-y','-v','error','-i',wav,'-af',af,'-ar',str(sr),'-ac','1','-c:a','libmp3lame','-b:a','40k',f"out/{c['id']}.mp3"], check=True)
    d = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f"out/{c['id']}.mp3"]).decode().strip())
    print(c['id'], round(d,2), os.path.getsize(f"out/{c['id']}.mp3"))
