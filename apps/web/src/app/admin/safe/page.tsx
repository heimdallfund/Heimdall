import type { Metadata } from "next";
import Link from "next/link";
import { Providers } from "@/components/Providers";
import { SafeSigner } from "./SafeSigner";

export const metadata: Metadata = { title: "Safe signing", robots: { index: false, follow: false } };

export default function SafePage() {
  return (
    <div className="mx-auto flex max-w-[1000px] flex-col gap-8 px-6 pb-24 pt-10">
      <header className="flex flex-col gap-2">
        <span className="eyebrow">Operations</span>
        <h1 className="text-[36px] font-bold tracking-[-0.03em]">Safe signing</h1>
        <p className="text-muted">Admin transactions for the Heimdall Safe on Elysium, signed here with owner wallets. Owner 1 approves, owner 2 executes. <Link href="/admin" className="font-medium text-brand hover:underline">Back to admin</Link></p>
      </header>
      <Providers><SafeSigner /></Providers>
    </div>
  );
}
