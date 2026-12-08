import json, sys, soundfile as sf, numpy as np
from kokoro_onnx import Kokoro
import os
T=os.environ.get("KOKORO_DIR","./")
k = Kokoro(T+"kokoro-v1.0.int8.onnx", T+"voices-v1.0.bin")
voice = sys.argv[1] if len(sys.argv)>1 else "af_heart"; speed=float(sys.argv[2]) if len(sys.argv)>2 else 1.05
story = json.load(open("story.json"))
GAP, LEAD, TAIL = 0.32, 0.55, 0.75
t = 0.0; out = []
for sc in story:
    s0 = t; t += LEAD; lines=[]
    for i, txt in enumerate(sc["lines"]):
        a, sr = k.create(txt, voice=voice, speed=speed, lang="en-us")
        # trim silence
        idx = np.where(np.abs(a) > 0.01)[0]; a = a[max(0,idx[0]-400):idx[-1]+1600]
        fn = f"wav/{sc['id']}_{i}.wav"; sf.write(fn, a, sr)
        d = len(a)/sr; lines.append({"t": round(t,3), "d": round(d,3), "text": txt, "wav": fn}); t += d + GAP
    t += TAIL - GAP + sc.get("extra",0)
    out.append({"id": sc["id"], "start": round(s0,3), "end": round(t,3), "lines": lines})
    print(sc["id"], round(t - s0,2))
json.dump(out, open("timing.json","w"), indent=1)
open("timing.js","w").write("window.TIMING="+json.dumps(out)+";")
print("TOTAL", round(t,2))
