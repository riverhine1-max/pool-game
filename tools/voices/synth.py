import json, subprocess, os, sys, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro('kokoro-v1.0.int8.onnx', 'voices-v1.0.bin')
CFG = {   # voice, speed, lang
  'narrator': ('bf_emma', 0.93, 'en-gb'),
  'r0': ('am_michael', 0.90, 'en-us'),    # Pete: warm old regular
  'r1': ('af_bella', 1.04, 'en-us'),      # Lucy: bright, confident
  'r2': ('am_onyx', 0.93, 'en-us'),       # Vince: low and gruff
  'r3': ('af_nova', 1.0, 'en-us'),        # Mina: cool smirk
  'r4': ('bm_george', 0.95, 'en-gb'),     # Hart: the professor
  'r5': ('af_kore', 1.0, 'en-us'),        # Sofia
  'r6': ('am_fenrir', 0.86, 'en-us'),     # Voss: deep and calm
}
clips = json.load(open('clips.json')); os.makedirs('out', exist_ok=True); only = sys.argv[1:]
for c in clips:
    if only and c['id'] not in only: continue
    v, sp, lang = CFG[c['voice']]
    samples, sr = k.create(c['text'], voice=v, speed=sp, lang=lang)
    wav = f"out/{c['id']}.wav"; sf.write(wav, samples, sr)
    af = 'silenceremove=start_periods=1:start_threshold=-48dB,areverse,silenceremove=start_periods=1:start_threshold=-48dB,areverse,loudnorm=I=-17:TP=-2:LRA=7,apad=pad_dur=0.12'
    subprocess.run(['ffmpeg','-y','-v','error','-i',wav,'-af',af,'-ar','24000','-ac','1','-c:a','libmp3lame','-b:a','48k',f"out/{c['id']}.mp3"], check=True)
    d = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f"out/{c['id']}.mp3"]).decode().strip())
    print(c['id'], v, round(d,2), os.path.getsize(f"out/{c['id']}.mp3"))
