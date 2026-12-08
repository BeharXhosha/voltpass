import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { RegistryStatus } from "@/components/RegistryStatus";
import { currentOrg } from "@/server/auth";
import { logoutAction } from "./auth-actions";

export const metadata: Metadata = {
  title: "VoltPass · battery passports you can check",
  description: "EU battery passports anchored in the Compellio Registry and verified on-chain.",
};

const NAV = [
    { href: "/manufacturer", label: "Manufacturer" },
  { href: "/service", label: "Workshop & Customs" },
  { href: "/market", label: "Buyer" },
  { href: "/second-life", label: "Second life" },
  { href: "/recycler", label: "Recycler" },
  { href: "/console", label: "Console" },
  { href: "/developers", label: "API" },
];

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const org = await currentOrg();
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-lg text-white">⚡</span>
              VoltPass
            </Link>
            <nav className="flex flex-1 flex-wrap gap-0.5 whitespace-nowrap text-sm">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-2 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-ink">
                  {n.label}
                </Link>
              ))}
            </nav>
            <RegistryStatus />
            <Link href="/scan" className="btn hidden bg-volt px-3 py-1.5 text-xs hover:bg-green-700 sm:inline-flex">📷 Verify a battery</Link>
            {org ? (
              <div className="flex items-center gap-2 text-xs">
                <Link href="/account" className="rounded-md bg-slate-100 px-2 py-1 font-medium hover:bg-slate-200" title={org.role}>{org.name.split(" ").slice(0, 2).join(" ")}</Link>
                <form action={logoutAction}><button className="text-slate-500 hover:text-ink">Sign out</button></form>
              </div>
            ) : (
              <Link href="/login" className="text-xs font-medium text-slate-600 hover:text-ink">Sign in</Link>
            )}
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
