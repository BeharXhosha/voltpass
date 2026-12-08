"""Procedural background music + voice mix for the VoltPass explainer."""
import json, numpy as np, soundfile as sf

SR = 44100
T = json.load(open("timing.json"))
S = {s["id"]: s for s in T}
DUR = S["pilot"]["end"] + 2.2
N = int(DUR * SR)
t = np.arange(N) / SR
BPM = 96.0
beat = 60 / BPM
bar = 4 * beat

def midi(m): return 440.0 * 2 ** ((m - 69) / 12)

def lowpass(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x); acc = 0.0
    # vectorised-ish one-pole via scipy-free loop in chunks
    from itertools import accumulate
    out = np.zeros_like(x)
    prev = 0.0
    for i in range(0, len(x), 4096):
        seg = x[i:i + 4096]
        o = np.empty_like(seg)
        for j, v in enumerate(seg):
            prev = (1 - a) * v + a * prev
            o[j] = prev
        out[i:i + 4096] = o
    return out

# chord progression (Am F C G), 2 bars each
CH = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]]
pad = np.zeros(N)
nb = int(DUR / bar) + 2
for b in range(0, nb, 2):
    ch = CH[(b // 2) % 4]
    s0, s1 = int(b * bar * SR), min(N, int((b + 2) * bar * SR))
    if s0 >= N: break
    tt = np.arange(s1 - s0) / SR
    env = np.minimum(1, tt / 1.2) * np.minimum(1, (tt[-1] - tt + 0.01) / 1.0)
    seg = np.zeros(s1 - s0)
    for m in ch + [ch[0] - 12]:
        for det in (-0.08, 0.08):
            f = midi(m + det)
            ph = (f * tt) % 1.0
            seg += (2 * ph - 1) * 0.18
    pad[s0:s1] += seg * env
pad = lowpass(pad, 900)

# arpeggio (pluck), 8th notes
arp = np.zeros(N)
def tri(x): return 2 * np.abs(2 * (x % 1) - 1) - 1
eighth = beat / 2
k = 0
while k * eighth < DUR:
    st = k * eighth
    b = int(st / bar)
    ch = CH[(b // 2) % 4]
    seq = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[2] + 12]
    m = seq[k % 8]
    s0 = int(st * SR); L = int(0.45 * SR); s1 = min(N, s0 + L)
    tt = np.arange(s1 - s0) / SR
    arp[s0:s1] += np.sin(2 * np.pi * midi(m) * tt) * np.exp(-tt * 9) * 0.5 + tri(midi(m) * 2 * tt) * np.exp(-tt * 14) * 0.08
    k += 1

# kick + soft hat
kick = np.zeros(N); hat = np.zeros(N)
rng = np.random.default_rng(7)
k = 0
while k * beat < DUR:
    st = k * beat; s0 = int(st * SR)
    L = int(0.35 * SR); s1 = min(N, s0 + L); tt = np.arange(s1 - s0) / SR
    f = 50 + 90 * np.exp(-tt * 30)
    kick[s0:s1] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 9)
    h0 = int((st + beat / 2) * SR); hl = int(0.05 * SR)
    if h0 + hl < N: hat[h0:h0 + hl] += rng.standard_normal(hl) * np.exp(-np.arange(hl) / SR * 80) * 0.25
    k += 1
hat = hat - lowpass(hat, 6000)

def gate(a, b, fade=1.0):
    g = np.clip((t - a) / fade, 0, 1) * np.clip((b - t) / fade, 0, 1)
    return g

idea0 = S["idea"]["start"]; tam0, tam1 = S["tamper"]["start"], S["tamper"]["end"]
end0 = S["pilot"]["lines"][1]["t"]
arp_g = np.clip(gate(2.0, DUR, 2.0) - 0.75 * gate(tam0, tam1, 0.6), 0, 1)
beat_g = np.clip(gate(idea0, end0, 1.5) - gate(tam0, tam1, 0.4), 0, 1)
music = pad * 0.55 + arp * 0.32 * arp_g + kick * 0.30 * beat_g + hat * 0.25 * beat_g
# tension drone in tamper scene
drone = np.sin(2 * np.pi * midi(40) * t) * 0.25 + np.sin(2 * np.pi * midi(46) * t) * 0.12
music += drone * gate(tam0, tam1 - 2.5, 0.8) * 0.6
music *= np.clip(t / 1.5, 0, 1) * np.clip((DUR - t) / 2.5, 0, 1)
music /= np.max(np.abs(music)) + 1e-9

# voice track
voice = np.zeros(N)
for s in T:
    for l in s["lines"]:
        a, sr = sf.read(l["wav"])
        if sr != SR:
            x = np.arange(int(len(a) * SR / sr)) * sr / SR
            a = np.interp(x, np.arange(len(a)), a)
        s0 = int(l["t"] * SR); s1 = min(N, s0 + len(a)); voice[s0:s1] += a[: s1 - s0]
voice /= np.max(np.abs(voice)) + 1e-9
# ducking envelope from voice
env = np.abs(voice)
win = int(0.25 * SR); kern = np.ones(win) / win
env = np.convolve(env, kern, mode="same"); env = np.clip(env / (env.max() + 1e-9) * 6, 0, 1)
duck = 1 - 0.55 * env
mix = voice * 0.92 + music * 0.20 * duck
mix /= np.max(np.abs(mix)) / 0.95
sf.write("mix.wav", np.stack([mix, mix], 1).astype(np.float32), SR)
print("dur", DUR)
