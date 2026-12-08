import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ScanLoader } from "@/components/Motif";
import { notFound } from "next/navigation";
import { getAddress, isAddress, type Address } from "viem";
import { Providers } from "@/components/Providers";
import { explorerAddress, short } from "@/lib/config";
import { WalletReport } from "./WalletReport";
import { HolderBadge } from "./HolderBadge";
import { BrandLogo } from "@/components/BrandLogo";

export async function generateMetadata({ params }: { params: Promise<{ address: string }> }): Promise<Metadata> {
  const { address } = await params;
  return { title: `Wallet Check · ${isAddress(address) ? short(address) : "invalid"}`, description: "Live token approvals of this wallet, ranked by risk.", robots: { index: false } };
}

type SP = Promise<{ chain?: string | string[] }>;
export default function Page({ params, searchParams }: { params: Promise<{ address: string }>; searchParams: SP }) {
  return <Suspense fallback={<div className="flex justify-center py-24"><ScanLoader /></div>}><Content params={params} searchParams={searchParams} /></Suspense>;
}

async function Content({ params, searchParams }: { params: Promise<{ address: string }>; searchParams: SP }) {
  const { address } = await params;
  if (!isAddress(address)) notFound();
  const a = getAddress(address) as Address;
  const q = (await searchParams).chain;
  // Elysium first; ?chain=robinhood for Robinhood Chain
  const net = (Array.isArray(q) ? q[0] : q) === "robinhood" ? "robinhood" : "elysium";
  const cid = net === "elysium" ? 99901 : undefined;
  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-5 pb-16 pt-12 md:px-8">
      <div className="flex flex-col gap-2">
        <Link href="/check" className="text-[14px] font-medium text-brand hover:underline">← Wallet Check</Link>
        <div className="flex flex-wrap gap-2">{(["elysium", "robinhood"] as const).map((n) => <Link key={n} href={`/check/${a}?chain=${n}`} className={`inline-flex min-h-9 items-center gap-2 rounded-sm border px-3 text-[13px] font-medium ${n === net ? "border-brand/40 bg-brand-soft text-brand" : "border-line text-muted hover:text-ink"}`}><BrandLogo name={n} size={16} />{n === "elysium" ? "Elysium" : "Robinhood Chain"}</Link>)}</div>
        <h1 className="text-[38px] md:text-[47px]">Approvals of <a href={explorerAddress(a, cid)} target="_blank" rel="noopener" className="font-mono text-[0.8em] hover:underline">{short(a)}</a></h1>
      </div>
      <Suspense fallback={null}><HolderBadge address={a} /></Suspense>
      <Providers><WalletReport key={net} address={a} net={net} /></Providers>
    </div>
  );
}
