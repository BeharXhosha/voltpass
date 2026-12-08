import json, subprocess
d=json.load(open("segs.json")); segs=d["segs"]; X=0.35
lens=[s["end"]-s["start"] for s in segs]
inputs=["-i",d["video"]]+sum([["-i",f'{s["id"]}.wav'] for s in segs],[])
f=[]
for i,s in enumerate(segs):
    f.append(f'[0:v]trim=start={s["start"]:.3f}:end={s["end"]:.3f},setpts=PTS-STARTPTS,fps=30,format=yuv420p[s{i}]')
prev="s0"; acc=lens[0]; starts=[0.0]
for i in range(1,len(segs)):
    off=acc-X
    f.append(f'[{prev}][s{i}]xfade=transition=fade:duration={X}:offset={off:.3f}[x{i}]')
    starts.append(off); prev=f"x{i}"; acc=off+lens[i]
total=acc
f.append(f'[{prev}]fade=t=in:d=0.5,fade=t=out:st={total-0.8:.2f}:d=0.8[v]')
for i,s in enumerate(segs):
    ms=int((starts[i]+0.25)*1000); f.append(f'[{i+1}:a]aresample=48000,adelay={ms}|{ms}[a{i}]')
# soft ambient pad
f.append(f"aevalsrc='0.5*sin(2*PI*110*t)+0.35*sin(2*PI*164.81*t)+0.3*sin(2*PI*220*t)+0.18*sin(2*PI*277.18*t)':s=48000:d={total:.2f},volume=0.022,tremolo=f=0.15:d=0.5,lowpass=f=900,afade=t=in:d=3,afade=t=out:st={total-3:.2f}:d=3[pad]")
f.append("".join(f'[a{i}]' for i in range(len(segs)))+f"amix=inputs={len(segs)}:normalize=0[voice]")
f.append("[voice][pad]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]")
cmd=["ffmpeg","-y",*inputs,"-filter_complex",";".join(f),"-map","[v]","-map","[a]","-c:v","libx264","-preset","medium","-crf","19","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k","-movflags","+faststart","VoltPass-demo.mp4"]
r=subprocess.run(cmd,capture_output=True,text=True); print(r.returncode, r.stderr[-600:] if r.returncode else "", "duration", round(total,1))
