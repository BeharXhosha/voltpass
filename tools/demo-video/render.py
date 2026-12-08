import json, subprocess
d=json.load(open("segs.json")); segs=d["segs"]
inputs=["-i",d["video"]]+sum([["-i",f'{s["id"]}.wav'] for s in segs],[])
vf=[];off=0;af=[]
for i,s in enumerate(segs):
    vf.append(f'[0:v]trim=start={s["start"]}:end={s["end"]},setpts=PTS-STARTPTS[v{i}]')
    ms=int((off+0.15)*1000)
    af.append(f'[{i+1}:a]aresample=48000,adelay={ms}|{ms}[a{i}]')
    off+=s["end"]-s["start"]
fc=";".join(vf)+";"+"".join(f'[v{i}]' for i in range(len(segs)))+f"concat=n={len(segs)}:v=1:a=0,fade=t=in:d=0.4,fade=t=out:st={off-0.6:.2f}:d=0.6[v];"+";".join(af)+";"+"".join(f'[a{i}]' for i in range(len(segs)))+f"amix=inputs={len(segs)}:normalize=0[a]"
cmd=["ffmpeg","-y",*inputs,"-filter_complex",fc,"-map","[v]","-map","[a]","-c:v","libx264","-preset","medium","-crf","20","-pix_fmt","yuv420p","-r","30","-c:a","aac","-b:a","160k","-movflags","+faststart","VoltPass-demo-v2.mp4"]
r=subprocess.run(cmd,capture_output=True,text=True); print(r.returncode, r.stderr[-300:] if r.returncode else "", "duration", round(off,1))
