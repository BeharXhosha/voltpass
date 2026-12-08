import QRCode from "qrcode";

export async function Qr({ value, size = 140 }: { value: string; size?: number }) {
  const svg = await QRCode.toString(value, { type: "svg", margin: 1, width: size });
  return <div className="inline-block rounded-lg border border-slate-200 bg-white p-1" style={{ width: size + 10 }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
