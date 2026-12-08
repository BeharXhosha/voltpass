# Explainer video (motion graphics)

A 2-minute animated explainer, rendered frame by frame. Nothing is screen-recorded live, so every run gives the same video.

| Step | Command | Output |
|---|---|---|
| 1. App screenshots (stack running, empty data) | `node shots.js` | `shots/*.png` (real app, seeded demo) |
| 2. Narration (Kokoro TTS, voice `af_heart`) | `KOKORO_DIR=… python3 tts.py af_heart 1.1` | `wav/*.wav`, `timing.json`, `timing.js` |
| 3. Frames (GSAP timeline seeked per frame, 30 fps, 1080p) | `npm i gsap && node render.js full` | `frames/*.jpg` |
| 4. Music + voice mix (procedural, ducked under voice) | `python3 music.py` | `mix.wav` |
| 5. Encode | `ffmpeg -framerate 30 -i frames/%05d.jpg -i mix.wav -c:v libx264 -crf 19 -pix_fmt yuv420p -c:a aac -af loudnorm=I=-15 -shortest out.mp4` | mp4 |

`story.json` holds the script: one TTS clip per sentence. Each scene's animations in `motion.html` are keyed to the start time of its sentences, and the subtitles come from the same timing. Change a sentence and re-run steps 2–5: everything stays in sync.

Preview single frames with `node render.js preview 12 47.5 90`. The images go to `prev/`.
