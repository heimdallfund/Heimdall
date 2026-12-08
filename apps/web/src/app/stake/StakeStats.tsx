import { connection } from "next/server";
import { explorerTx } from "@/lib/config";
import { aprOf, readStakingStats } from "@/lib/stakingStats";
import { readHeimMarket } from "@/lib/heimMarket";

const usd = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(2)}`);
const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v.toLocaleString("en-US", { maximumFractionDigits: 0 }));
const day = (t: number) => (t ? new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC" : "—");

/** Live staking numbers and the history of fee payouts to stakers, straight from Elysium. */
export async function StakeStats() {
  await connection();
  const [s, m] = await Promise.all([readStakingStats().catch(() => null), readHeimMarket().catch(() => null)]);
  if (!s) return null;
  const apr = aprOf(s, m?.priceUsd ?? null);
  const live = s.streamEnds * 1000 > Date.now();
  const cells: [string, string, string][] = [
    ["Total staked", big(s.totalStaked), m?.priceUsd ? `${usd(s.totalStaked * m.priceUsd)} at today's price` : "$HEIM"],
    ["Paying now", s.perDay > 0 ? `${usd(s.perDay)} / day` : "$0 / day", live ? `stream ends ${day(s.streamEnds)}` : "waiting for the next payout"],
    ["APR at today's rate", apr === null ? "—" : `${(apr * 100).toFixed(apr < 0.1 ? 2 : 1)}%`, "changes with fees, price and stake"],
    ["Paid to stakers", usd(s.distributed), `${usd(s.claimed)} claimed so far`],
  ];
  return (
    <section aria-labelledby="stats" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="stats" className="display text-[35px]">Staking, live</h2>
        <p className="text-[13px] text-muted">Read from the staking contract and fee splitter on Elysium</p>
      </div>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        {cells.map(([k, v, sub]) => <div key={k} className="bg-panel p-5"><dt className="text-[13px] text-muted">{k}</dt><dd className="mt-1.5 font-mono text-[22px]">{v}</dd><dd className="mt-0.5 text-[12.5px] text-muted">{sub}</dd></div>)}
      </dl>
      <div className="overflow-x-auto rounded-xl border border-line bg-panel">
        <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
          <caption className="sr-only">Fee payouts to stakers</caption>
          <thead><tr className="bg-ice text-[13px]"><th scope="col" className="px-5 py-3 font-semibold">Payout</th><th scope="col" className="px-5 py-3 text-right font-semibold">To stakers</th><th scope="col" className="px-5 py-3 text-right font-semibold">To treasury</th><th scope="col" className="px-5 py-3 text-right font-semibold">Tx</th></tr></thead>
          <tbody>{s.payouts.length === 0 ? (
            <tr className="border-t border-line"><td colSpan={4} className="px-5 py-5 text-[14px] text-muted">The first payout lands with the next daily fee split. Each one streams to stakers over 7 days.</td></tr>
          ) : s.payouts.map((p) => (
            <tr key={p.tx} className="border-t border-line">
              <td className="px-5 py-3 text-[14px]">{day(p.at)}</td>
              <td className="px-5 py-3 text-right font-mono text-[14px] text-allow">{usd(p.toStakers)}</td>
              <td className="px-5 py-3 text-right font-mono text-[14px] text-muted">{p.toTreasury === null ? "—" : usd(p.toTreasury)}</td>
              <td className="px-5 py-3 text-right font-mono text-[13px]"><a href={explorerTx(p.tx, 99901)} target="_blank" rel="noopener" className="text-brand hover:underline">{p.tx.slice(0, 8)}…</a></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="text-[13px] text-muted">APR is what today&apos;s payout speed would add up to over a year at today&apos;s $HEIM price. It is a snapshot, not a promise, and can be zero.</p>
    </section>
  );
}
