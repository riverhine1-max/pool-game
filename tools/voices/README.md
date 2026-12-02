# Voices

The story-scene voices are rendered offline with [Piper](https://github.com/OHF-Voice/piper1-gpl) (neural text-to-speech) from permissively licensed voices, then embedded in the game by `scripts/build-voices.mjs`. Nothing here runs in the browser.

1. `clips.json` lists every line (id, which voice, the words). Regenerate it from `src/campaign/chapters.js` if the story text changes.
2. `synth.py` renders `out/<id>.mp3` (mono, 22 kHz, loudness-matched). It needs `pip install piper-tts` and the voice files from https://huggingface.co/rhasspy/piper-voices (cori, alba, kristin, joe and libritts_r, all CC0, public domain or CC BY 4.0; see the model cards) in a `voices/` folder.
3. `node scripts/build-voices.mjs tools/voices/out` writes `src/audio/voicedata.js`.

Each rival has a voice setting (speaker, pace, pitch) in `CFG` in `synth.py`; change it and re-run `python synth.py <id> ...` for the lines you want to redo.
