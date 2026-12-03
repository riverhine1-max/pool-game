# Voices

The story-scene voices are rendered offline with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (an open neural text-to-speech model, Apache 2.0) through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx), then embedded in the game by `scripts/build-voices.mjs`. Nothing here runs in the browser.

1. `clips.json` lists every line (id, which voice, the words). Regenerate it from `src/campaign/chapters.js` if the story text changes.
2. `synth.py` renders `out/<id>.mp3` (mono, loudness-matched). It needs `pip install kokoro-onnx soundfile numpy` and the model files `kokoro-v1.0.int8.onnx` and `voices-v1.0.bin` from the kokoro-onnx releases, in the folder you run it from. It also needs `ffmpeg`.
3. `node scripts/build-voices.mjs tools/voices/out tools/voices/clips.json` writes `src/audio/voicedata.js`.

Each rival has a voice and a pace in `CFG` in `synth.py`; change it and re-run for the lines you want to redo.
