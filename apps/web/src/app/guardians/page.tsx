import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { explorerAddress } from "@/lib/config";
import { GUARDIAN_MIN, readHeimHolders } from "@/lib/heimHolders";
import { LogoRow } from "@/components/BrandLogo";

export const metadata: Metadata = { title: "Guardians", description: "Every wallet holding or staking 5,000,000 $HEIM or more on Elysium." };

const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v.toLocaleString("en-US", { maximumFractionDigits: 0 }));
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

async function Board() {
  await connection();
  const b = await readHeimHolders().catch(() => null);
  if (!b) return <p className="card p-6 text-[15px] text-muted">The board fills in once $HEIM is live on Elysium.</p>;
  return (
    <section aria-labelledby="board" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="board" className="display text-[35px]">Holders</h2>
        <p className="text-[13px] text-muted">{b.guardians} Guardian{b.guardians === 1 ? "" : "s"} · {b.count} holders · held + staked, live from Elysium</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-panel">
        <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
          <thead><tr className="bg-ice text-[13px]"><th scope="col" className="px-5 py-3 font-semibold">#</th><th scope="col" className="px-5 py-3 font-semibold">Wallet</th><th scope="col" className="px-5 py-3 text-right font-semibold">Held</th><th scope="col" className="px-5 py-3 text-right font-semibold">Staked</th><th scope="col" className="px-5 py-3 text-right font-semibold">Total</th><th scope="col" className="px-5 py-3 text-right font-semibold"><span className="sr-only">Badge</span></th></tr></thead>
          <tbody>{b.holders.slice(0, 100).map((h, i) => (
            <tr key={h.address} className="border-t border-line">
              <td className="px-5 py-3 font-mono text-[14px] text-muted">{i + 1}</td>
              <td className="px-5 py-3 font-mono text-[14px]"><a href={explorerAddress(h.address, 99901)} target="_blank" rel="noopener" className="hover:text-brand">{short(h.address)}</a>{h.team && <span className="ml-2 rounded-sm border border-line px-1.5 py-0.5 font-sans text-[11.5px] text-muted">Team</span>}</td>
              <td className="px-5 py-3 text-right font-mono text-[14px]">{big(h.held)}</td>
              <td className="px-5 py-3 text-right font-mono text-[14px]">{h.staked > 0 ? big(h.staked) : "—"}</td>
              <td className="px-5 py-3 text-right font-mono text-[14px] font-medium">{big(h.total)}</td>
              <td className="px-5 py-3 text-right text-[13px]">{h.guardian && !h.team ? <Link href={`/guardians/${h.address}`} className="inline-flex items-center gap-1.5 rounded-sm bg-brand-soft px-2 py-1 font-medium text-brand hover:underline">Guardian</Link> : <Link href={`/guardians/${h.address}`} className="text-muted hover:text-brand">{h.team ? "" : `${big(GUARDIAN_MIN - h.total)} to go`}</Link>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function Page() {
  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-10 px-5 pb-20 pt-14 md:px-8">
      <header className="flex flex-col gap-3">
        <span className="eyebrow">Guardians</span>
        <h1 className="max-w-[780px] text-[50px] md:text-[68px]">The wallets that hold the line.</h1>
        <p className="max-w-[640px] text-[18px] leading-relaxed text-muted">Hold or stake {GUARDIAN_MIN.toLocaleString("en-US")} $HEIM and your wallet becomes a Guardian: 5x free Shield checks, 2x Guardian Points, a bigger cut on Signals, lower vault fees and a badge you can share. Staked $HEIM counts.</p>
        <LogoRow className="mt-1" items={[{ token: "HEIM", label: "Hold or stake $HEIM" }, { brand: "elysium", label: "Elysium" }]} />
        <div className="mt-2 flex flex-wrap gap-3"><Link href="/stake" className="btn btn-primary">Stake $HEIM</Link><Link href="/how-to-buy" className="btn">How to buy</Link></div>
      </header>
      <Suspense fallback={<div className="h-[320px] animate-pulse rounded-xl border border-line bg-ice" />}><Board /></Suspense>
    </div>
  );
}
