import type { Metadata } from "next";
import Link from "next/link";
import { ELYSIUM_ADDRESSES } from "@/lib/config";
import { connection } from "next/server";
import { heimAddress } from "@/lib/heim";
import { Providers } from "@/components/Providers";
import { Faq, Steps } from "@/components/ProductSections";
import { LaunchBanner, AuditNotice } from "@/components/Preview";
import { StakePanel } from "./StakePanel";
import { Stakers } from "./Stakers";
import { StakeStats } from "./StakeStats";
import { Suspense } from "react";

import { LogoRow } from "@/components/BrandLogo";
export const metadata: Metadata = { title: "Stake $HEIM", description: "Stake $HEIM and earn a share of Heimdall protocol fees, paid in USDC. No lock-up." };

/** The panel opens by itself once $HEIM has launched on Elysium and the staking contract is set. */
async function Panel() {
  await connection();
  const heim = await heimAddress();
  const staking = ELYSIUM_ADDRESSES.staking;
  if (!heim || !staking) return <LaunchBanner>Staking opens when $HEIM launches on Elysium. The contract is written, tested and goes live with the token.</LaunchBanner>;
  return (
    <>
      <Providers><StakePanel staking={staking} heim={heim} /></Providers>
      <Suspense fallback={<div className="h-[220px] animate-pulse rounded-xl border border-line bg-ice" />}><StakeStats /></Suspense>
      <Suspense fallback={<div className="h-[160px] animate-pulse rounded-xl border border-line bg-ice" />}><Stakers /></Suspense>
    </>
  );
}

export default function Page() {
  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-10 px-5 pb-20 pt-14 md:px-8">
      <header className="flex flex-col gap-3">
        <span className="eyebrow">Stake $HEIM</span>
        <h1 className="max-w-[760px] text-[50px] md:text-[68px]">Earn from every check, call and vault.</h1>
        <p className="max-w-[640px] text-[18px] leading-relaxed text-muted">Half of the protocol fees Heimdall collects in USDC go to $HEIM stakers. The rest funds the treasury. No lock-up, no emissions: only fees people actually paid.</p>
        <LogoRow className="mt-1" items={[{ token: "HEIM", label: "Stake $HEIM" }, { token: "USDC", label: "Earn USDC" }, { brand: "elysium", label: "Elysium" }]} />
      </header>
      <AuditNotice />
      <Suspense fallback={<div className="h-[200px] animate-pulse rounded-xl border border-line bg-ice" />}><Panel /></Suspense>
      <Steps title="Where the USDC comes from" steps={[
        ["signal", "Fees are paid", "Signals take a cut of every paid call. Vaults pay a platform fee on profit. All of it goes to the fee splitter."],
        ["coins", "The splitter shares it", "Once a day the splitter sends the stakers' share to the staking contract and the rest to the treasury."],
        ["chart", "Stakers earn by the second", "Each payout streams over 7 days, pro rata to your stake. Claim any time."],
      ]} />
      <Faq items={[
        ["What share goes to stakers?", "50% of USDC fees at launch. The contract caps it at 80%; changing it needs the 2-of-3 Safe and is logged in the Trust center."],
        ["Is there a lock-up?", "No. You can withdraw your $HEIM and claim your USDC at any time."],
        ["Why is the payout streamed?", "So nobody can stake a large amount right before a payout and leave right after. Rewards go to people who stay staked."],
        ["Is this a promise of returns?", "No. Rewards depend entirely on fees people pay to use Heimdall, and can be zero. Read the risk disclosure before you stake."],
      ]} />
      <p className="text-[13px] text-muted">See the <Link href="/legal/risk" className="font-medium text-brand hover:underline">risk disclosure</Link> and the <Link href="/token" className="font-medium text-brand hover:underline">$HEIM page</Link>.</p>
    </div>
  );
}
