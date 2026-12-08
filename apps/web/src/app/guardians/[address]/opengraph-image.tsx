import { getAddress, isAddress, type Address } from "viem";
import { C, Card, Head, Row, ogImage, OG_SIZE } from "@/lib/og";
import { readGuardian } from "@/lib/guardian";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Heimdall Guardian badge";

const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v.toLocaleString("en-US", { maximumFractionDigits: 0 }));

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const a = (isAddress(address) ? getAddress(address) : "0x0000000000000000000000000000000000000000") as Address;
  const g = await readGuardian(a).catch(() => null);
  const yes = !!g?.guardian;
  return ogImage({
    foot: "Elysium · 99901",
    eyebrow: "$HEIM · Elysium",
    title: yes ? [[{ t: "Guardian." }], [{ t: "Holding", blue: true }], [{ t: "the line.", blue: true }]] : [[{ t: "On the way" }], [{ t: "to Guardian.", blue: true }]],
    titleSize: 92,
    sub: `${a.slice(0, 6)}…${a.slice(-4)}`,
    path: "/guardians",
    visual: (
      <Card style={{ width: 460 }}>
        <Head right={yes ? "GUARDIAN" : "HOLDER"}>$HEIM</Head>
        <Row k="Total" v={g ? big(g.total) : "—"} />
        <Row k="Staked" v={g ? big(g.staked) : "—"} vColor={C.brand} />
        <Row k="Shield checks / day" v={yes ? "5,000" : "1,000"} vColor={yes ? C.brand : C.ink} last />
      </Card>
    ),
  });
}
