import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getAddress, isAddress, type Address } from "viem";
import { explorerAddress, short } from "@/lib/config";
import { readGuardian } from "@/lib/guardian";
import { GUARDIAN_MIN } from "@/lib/heimHolders";
import { Icon } from "@/components/Icons";

export async function generateMetadata({ params }: { params: Promise<{ address: string }> }): Promise<Metadata> {
  const { address } = await params;
  return { title: `Guardian · ${isAddress(address) ? short(address) : "invalid"}`, description: "A Heimdall Guardian: this wallet holds or stakes 5,000,000 $HEIM or more on Elysium." };
}

const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v.toLocaleString("en-US", { maximumFractionDigits: 0 }));
const PERKS = ["5x free Shield checks per day", "2x Guardian Points on everything you earn", "95 / 5 Signals split for providers", "12.5% vault fee instead of 15%", "Guardian badge on the leaderboard"];

async function Badge({ a }: { a: Address }) {
  await connection();
  const g = await readGuardian(a).catch(() => null);
  if (!g) return <p className="card p-6 text-muted">Could not read this wallet right now. Try again in a minute.</p>;
  const share = `https://x.com/intent/post?text=${encodeURIComponent(g.guardian ? "My wallet is a Heimdall Guardian. Holding $HEIM on Elysium." : "Working toward Heimdall Guardian on Elysium.")}&url=${encodeURIComponent(`https://heimdall.fund/guardians/${a}`)}`;
  return (
    <div className="grid gap-6 md:grid-cols-[1.1fr_1fr]">
      <div className={`card flex flex-col gap-5 p-7 ${g.guardian ? "border-brand/40" : ""}`}>
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand-3d-168.webp" alt="" width={56} height={68} className="float-3d" />
          <div className="flex flex-col">
            <span className="eyebrow">{g.guardian ? "Guardian" : "Not a Guardian yet"}</span>
            <a href={explorerAddress(a, 99901)} target="_blank" rel="noopener" className="font-mono text-[15px] hover:text-brand">{short(a)}</a>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line">
          {([["Total", big(g.total)], ["Held", big(g.held)], ["Staked", big(g.staked)]] as const).map(([k, v]) => <div key={k} className="bg-panel p-4"><dt className="text-[12.5px] text-muted">{k}</dt><dd className="mt-1 font-mono text-[19px]">{v}</dd></div>)}
        </dl>
        {!g.guardian && (
          <div className="flex flex-col gap-2">
            <div className="h-2 overflow-hidden rounded-full bg-ice"><div className="h-full bg-brand" style={{ width: `${Math.min(100, (g.total / GUARDIAN_MIN) * 100)}%` }} /></div>
            <p className="text-[14px] text-muted">{big(GUARDIAN_MIN - g.total)} more $HEIM, held or staked, makes this wallet a Guardian.</p>
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <a href={share} target="_blank" rel="noopener" className="btn btn-primary">Share on X</a>
          <Link href={g.guardian ? "/stake" : "/how-to-buy"} className="btn">{g.guardian ? "Stake to earn USDC" : "How to buy $HEIM"}</Link>
        </div>
      </div>
      <div className="card flex flex-col gap-3 p-7">
        <h2 className="text-[13px] font-semibold text-muted">What a Guardian gets</h2>
        <ul className="flex flex-col gap-3">{PERKS.map((p) => (
          <li key={p} className="flex items-center gap-3 text-[15px]"><span className={`inline-flex size-6 items-center justify-center rounded-full ${g.guardian ? "bg-allow-soft text-allow" : "bg-ice text-muted"}`}><Icon name="check" size={14} /></span>{p}</li>
        ))}</ul>
        <p className="mt-auto text-[13px] text-muted">Checked onchain on Elysium every time a perk applies. Staked $HEIM counts.</p>
      </div>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ address: string }> }) {
  return <Suspense fallback={<div className="mx-auto h-[300px] max-w-[1120px] animate-pulse rounded-xl border border-line bg-ice" />}><Content params={params} /></Suspense>;
}

async function Content({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isAddress(address)) notFound();
  const a = getAddress(address) as Address;
  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-8 px-5 pb-20 pt-12 md:px-8">
      <Link href="/guardians" className="text-[14px] font-medium text-brand hover:underline">← All Guardians</Link>
      <Suspense fallback={<div className="h-[300px] animate-pulse rounded-xl border border-line bg-ice" />}><Badge a={a} /></Suspense>
    </div>
  );
}
