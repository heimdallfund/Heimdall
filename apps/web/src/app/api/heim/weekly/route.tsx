import { C, Card, Head, Row, ogImage } from "@/lib/og";
import { aprOf, readStakingStats } from "@/lib/stakingStats";
import { readHeimMarket } from "@/lib/heimMarket";
import { readHeimHolders } from "@/lib/heimHolders";
import { readStakers } from "@/lib/stakers";

import { connection } from "next/server";

const usd = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(2)}`);
const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v.toLocaleString("en-US", { maximumFractionDigits: 0 }));
const d = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Weekly staking report card: USDC paid to $HEIM stakers in the last 7 days, ready to post. */
export async function GET() {
  await connection();
  const [s, m, h, k] = await Promise.all([readStakingStats().catch(() => null), readHeimMarket().catch(() => null), readHeimHolders().catch(() => null), readStakers(1).catch(() => null)]);
  const now = Date.now(), since = now - 7 * 86_400_000;
  const week = (s?.payouts ?? []).filter((p) => p.at * 1000 >= since);
  const paid = week.reduce((a, p) => a + p.toStakers, 0);
  const apr = s ? aprOf(s, m?.priceUsd ?? null) : null;
  return ogImage({
    foot: "Elysium · 99901",
    eyebrow: `Week of ${d(since)} – ${d(now)} · UTC`,
    title: [[{ t: usd(paid), blue: true }], [{ t: "paid to" }], [{ t: "$HEIM stakers.", raw: false }]],
    titleSize: 88,
    sub: "Half of every Heimdall fee, split onchain on Elysium, paid in USDC.",
    path: "/stake",
    visual: (
      <Card style={{ width: 470 }}>
        <Head right="ELYSIUM">This week</Head>
        <Row k="Payouts" v={String(week.length)} />
        <Row k="APR at today's rate" v={apr === null ? "—" : `${(apr * 100).toFixed(1)}%`} vColor={C.brand} />
        <Row k="Total staked" v={s ? `${big(s.totalStaked)} $HEIM` : "—"} />
        <Row k="Stakers" v={k ? String(k.count) : "—"} />
        <Row k="Guardians" v={h ? String(h.guardians) : "—"} />
        <Row k="All-time to stakers" v={s ? usd(s.distributed) : "—"} last />
      </Card>
    ),
  });
}
