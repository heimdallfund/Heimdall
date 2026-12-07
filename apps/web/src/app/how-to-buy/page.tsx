/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { BrandLogo } from "@/components/BrandLogo";
import { heimAddress } from "@/lib/heim";
import { AddChain, CopyCA } from "./AddChain";

export const metadata: Metadata = { title: "How to buy $HEIM", description: "Wallet, Elysium, HYPE, then $HEIM on Montra: the five steps, with the one contract address to trust." };

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card flex gap-5 p-6">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink font-mono text-[15px] font-semibold text-paper">{n}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-3"><h2 className="text-[22px] font-semibold">{title}</h2>{children}</div>
    </section>
  );
}

async function Buy() {
  await connection();
  const ca = await heimAddress();
  if (!ca) return <p className="text-[15px] text-muted">The contract address appears here the moment $HEIM launches.</p>;
  return (
    <>
      <p className="text-[15px] leading-relaxed text-muted">$HEIM launched on Montra and trades in a Uniswap v4 pool against HYPE. Open Montra, paste the contract address, choose an amount of HYPE and buy.</p>
      <CopyCA ca={ca} />
      <div className="flex flex-wrap gap-3">
        <a href="https://montramarkets.xyz" target="_blank" rel="noopener" className="btn btn-primary inline-flex min-h-11 items-center gap-2 px-5">Buy on Montra</a>
        <Link href={`/token-check/${ca}?chain=elysium`} className="btn btn-secondary min-h-11 px-5">See $HEIM&apos;s Token Check</Link>
      </div>
    </>
  );
}

export default function Page() {
  return (
    <div className="mx-auto flex max-w-[820px] flex-col gap-6 px-5 pb-20 pt-14 md:px-8">
      <header className="flex flex-col gap-3">
        <span className="eyebrow">$HEIM</span>
        <h1 className="text-[48px] md:text-[64px]">How to buy $HEIM</h1>
        <p className="max-w-[620px] text-[18px] leading-relaxed text-muted">Five steps, about ten minutes the first time. $HEIM lives on Elysium, Kinetiq&apos;s Layer 2 on Hyperliquid, where gas is paid in HYPE.</p>
      </header>

      <div className="rounded-xl border border-warn bg-warn-soft px-5 py-4 text-[14.5px] leading-relaxed">
        <b>Only trust the contract address on <Link href="/token" className="underline">heimdall.fund/token</Link>.</b> Copycat tokens use the same name and logo. Heimdall never DMs you, and nobody from Heimdall will ask for your seed phrase.
      </div>

      <Step n={1} title="Get a wallet">
        <p className="text-[15px] leading-relaxed text-muted">Any EVM wallet works. Install one, write the recovery phrase down on paper and keep it offline.</p>
        <div className="flex flex-wrap gap-2">
          {([["metamask", "MetaMask"], ["rabby", "Rabby"], ["coinbase", "Coinbase Wallet"], ["rainbow", "Rainbow"], ["phantom", "Phantom"]] as const).map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-2 rounded-full border border-line bg-panel py-1.5 pl-1.5 pr-3.5 text-[14px] font-medium"><BrandLogo name={k} size={24} />{l}</span>
          ))}
        </div>
      </Step>

      <Step n={2} title="Add Elysium">
        <AddChain />
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-xl bg-ice px-5 py-4 text-[14px]">
          <dt className="text-muted">Network</dt><dd className="inline-flex items-center gap-2 font-medium"><BrandLogo name="elysium" size={18} />Elysium</dd>
          <dt className="text-muted">Chain ID</dt><dd className="font-mono">99901</dd>
          <dt className="text-muted">RPC</dt><dd className="break-all font-mono">https://rpc.elysium.kinetiq.xyz</dd>
          <dt className="text-muted">Currency</dt><dd className="font-mono">HYPE</dd>
          <dt className="text-muted">Explorer</dt><dd className="break-all font-mono">https://elysium.kinetiq.xyz</dd>
        </dl>
      </Step>

      <Step n={3} title="Get HYPE on Elysium">
        <p className="text-[15px] leading-relaxed text-muted">Move HYPE from HyperEVM to Elysium with the official bridge: HYPE moves 1:1 and pays the gas on Elysium. Keep a little extra for gas; every transaction costs a fraction of a cent.</p>
        <ul className="flex flex-col gap-2 text-[15px]">
          <li className="flex items-start gap-3"><BrandLogo name="elysium" size={24} /><span><a href="https://elysium.kinetiq.xyz" target="_blank" rel="noopener" className="font-semibold text-brand hover:underline">Elysium bridge</a>: the official bridge from HyperEVM, run by Kinetiq.</span></li>
        </ul>
        <p className="text-[13px] text-muted">Fake bridge sites exist. Use the link above.</p>
      </Step>

      <Step n={4} title="Buy $HEIM">
        <Suspense fallback={<div className="h-[120px] animate-pulse rounded-xl bg-ice" />}><Buy /></Suspense>
      </Step>

      <Step n={5} title="Stake it (optional)">
        <p className="text-[15px] leading-relaxed text-muted">Stake $HEIM to earn half of every Heimdall fee, paid in USDC. No lock-up. Holding or staking 5,000,000 also makes Heimdall cheaper: 5× free Shield checks, a 12.5% vault fee and the 95/5 Signals split.</p>
        <div className="flex flex-wrap gap-3"><Link href="/stake" className="btn btn-primary min-h-11 px-5">Stake $HEIM</Link><Link href="/token" className="btn btn-secondary min-h-11 px-5">What $HEIM does</Link></div>
      </Step>

      <p className="text-[13px] text-muted">Nothing here is financial advice. Memecoins and new tokens can lose all their value; read the <Link href="/legal/risk" className="underline">risk disclosure</Link>.</p>
    </div>
  );
}
