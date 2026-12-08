"use client";
/**
 * Scan a battery's QR code (camera, or a photo of the label) or type a VIN / serial / TAR id.
 * Decoding runs in the browser with jsQR; nothing is uploaded.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";

export function Scanner() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [q, setQ] = useState("");

  async function go(text: string) {
    const t = text.trim();
    if (!t) return;
    const m = /\/p\/([^?#\s]+)/.exec(t);
    if (m) return router.push(`/p/${m[1]}`);
    if (t.startsWith("urn:tar:")) return router.push(`/p/${encodeURIComponent(t)}`);
    setMsg(`Searching the Registry for “${t}”…`);
    const r = await fetch(`/api/v1/passports?q=${encodeURIComponent(t)}`);
    const j = await r.json();
    if (r.ok) router.push(`/p/${encodeURIComponent(j.tarId)}`);
    else setMsg(j.error ?? "Not found");
  }

  function decode(source: CanvasImageSource, w: number, h: number) {
    const c = canvas.current!;
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, w, h);
    const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
    return code?.data ?? null;
  }

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const tick = () => {
          if (stopped) return;
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            const data = decode(v, v.videoWidth, v.videoHeight);
            if (data) {
              setOn(false);
              setMsg("QR code found");
              go(data);
              return;
            }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        setMsg(`Camera not available: ${(e as Error).message}. Use a photo of the label instead.`);
        setOn(false);
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);

  async function fromPhoto(file: File) {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const data = decode(img, Math.round(img.width * scale), Math.round(img.height * scale));
    URL.revokeObjectURL(img.src);
    if (data) go(data);
    else setMsg("No QR code found in that photo.");
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="overflow-hidden rounded-xl bg-ink">
          <video ref={video} playsInline muted className={`aspect-square w-full object-cover ${on ? "" : "hidden"}`} />
          {!on && <div className="grid aspect-square place-items-center text-6xl text-white/40">⌗</div>}
        </div>
        <canvas ref={canvas} className="hidden" />
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={() => { setMsg(null); setOn(!on); }}>{on ? "Stop camera" : "📷 Scan with camera"}</button>
          <label className="btn-ghost cursor-pointer text-center">
            🖼 From photo
            <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && fromPhoto(e.target.files[0])} />
          </label>
        </div>
        {msg && <p className="text-sm text-slate-600">{msg}</p>}
      </div>
      <form className="card flex gap-2" onSubmit={(e) => { e.preventDefault(); go(q); }}>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="VIN, serial number or TAR id" />
        <button className="btn-ghost">Find</button>
      </form>
    </div>
  );
}
