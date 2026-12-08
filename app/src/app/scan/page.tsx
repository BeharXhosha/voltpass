import { Scanner } from "@/components/client/Scanner";

export const metadata = { title: "Scan a battery · VoltPass" };

export default function Scan() {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <p className="label">For buyers, inspectors and workshops</p>
        <h1 className="h1">Scan a battery</h1>
        <p className="text-sm text-slate-600">
          Point your phone at the passport QR code on the battery or vehicle. VoltPass reads every version of its TAR from the Compellio Registry
          and checks each one against the smart contract before showing you anything.
        </p>
      </div>
      <Scanner />
    </div>
  );
}
