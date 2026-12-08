# Automatic demo video

Animated title cards (slides.html) + the live demo recorded with Playwright (captions, spotlight), cross-fades, a soft synthesized pad and a free offline text-to-speech voice (Kokoro).

```bash
# 1. clean stack + demo battery
docker compose down -v && docker compose up -d
#    open http://localhost:3000 and click "Run the demo battery" once

# 2. voice (one-time downloads, ~120 MB, from github.com/thewh1teagle/kokoro-onnx releases)
pip install kokoro-onnx soundfile
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
python3 tts.py            # writes <scene>.wav and the durations into narration.json

# 3. record (needs Playwright) and render (needs ffmpeg)
node rec.js && python3 render.py   # → VoltPass-demo-v2.mp4
```

Edit `narration.json` to change what is said and the on-screen captions.
