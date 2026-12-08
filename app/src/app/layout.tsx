import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { RegistryStatus } from "@/components/RegistryStatus";

export const metadata: Metadata = {
  title: "VoltPass · battery passports you can check",
  description: "EU battery passports anchored in the Compellio Registry and verified on-chain.",
};

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/manufacturer", label: "1 · Manufacturer" },
  { href: "/service", label: "2 · Workshop & Customs" },
  { href: "/market", label: "3 · Buyer" },
  { href: "/second-life", label: "4 · Second life" },
  { href: "/recycler", label: "5 · Recycler" },
  { href: "/console", label: "Trust console" },
];

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-lg text-white">⚡</span>
              VoltPass
            </Link>
            <nav className="flex flex-1 flex-wrap gap-1 text-sm">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-ink">
                  {n.label}
                </Link>
              ))}
            </nav>
            <RegistryStatus />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-slate-500">
          VoltPass PoC · BlockJump Open Innovation Challenge 2 · every passport version is a TAR in the Compellio Registry and is verified against its smart contract.
        </footer>
      </body>
    </html>
  );
}
