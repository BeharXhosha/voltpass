import json, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("kokoro-v1.0.int8.onnx", "voices-v1.0.bin")
items = json.load(open("narration.json"))
for it in items:
    s, sr = k.create(it["text"], voice="am_michael", speed=1.08, lang="en-us")
    sf.write(f'{it["id"]}.wav', s, sr)
    it["dur"] = round(len(s) / sr, 2)
    print(it["id"], it["dur"])
json.dump(items, open("narration.json", "w"), indent=1)
print("total", sum(i["dur"] for i in items))
