# Ambience

The campaign rooms loop real recordings (CC0), embedded by `scripts/build-ambience.mjs` as `src/audio/ambdata.js`.

| Room | Source (Internet Archive) |
| --- | --- |
| Corner Bar | Designer's Choice UCS Collection – Ambiences: "Restaurant Or Bar Walla" (Nicholas A. Judy) |
| Back Room | SSE Library: Ambience: "Saloon; barroom; or indoor party walla; men", low-passed, over a muffled stretch of the Designer's Choice thunderstorm recording (rain on the window); no fan hiss |
| Bowling Lounge | Designer's Choice UCS Collection – Ambiences: "Bowling Alley, Ball Drops, Pins Crash, Walla" (Nicholas A. Judy) |
| Rooftop | Designer's Choice UCS Collection – Ambiences: "Traffic, During Thunderstorm, Nighttime" (Nicholas A. Judy): rain and city traffic |

`make_loops.py` picks the steadiest stretch of each recording, cross-fades its tail into its head so the loop is seamless, matches the level and writes `out/amb_<room>.mp3` (mono, 22 kHz, 40 kbps). Needs numpy, soundfile and ffmpeg.
