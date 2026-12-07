"use client";
/* eslint-disable @next/next/no-img-element */
/**
 * Pick the network a check runs on: Robinhood Chain or Elysium. Logos only from public/logos; no chain config is
 * imported here, so the homepage keeps viem out of its first load.
 */
export type NetworkKey = "robinhood" | "elysium";

export const NETWORK_UI: Record<NetworkKey, { label: string; logo: string; chainId: number; stable: string; stableSymbol: string; round?: boolean }> = {
  elysium: { label: "Elysium", logo: "/logos/elysium.svg", chainId: 99901, stable: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65", stableSymbol: "USDC", round: true },
  robinhood: { label: "Robinhood Chain", logo: "/logos/robinhood-badge.svg", chainId: process.env.NEXT_PUBLIC_CHAIN === "testnet" ? 46630 : 4663, stable: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168", stableSymbol: "USDG" },
};
/** The network every picker starts on. */
export const DEFAULT_NETWORK: NetworkKey = "elysium";

export function NetworkSwitch({ value, onChange, className = "", compact = false }: { value: NetworkKey; onChange: (n: NetworkKey) => void; className?: string; compact?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Network" className={`inline-flex items-center gap-0.5 rounded-sm border border-line bg-panel p-0.5 ${className}`}>
      {(Object.keys(NETWORK_UI) as NetworkKey[]).map((k) => {
        const n = NETWORK_UI[k];
        const on = k === value;
        return (
          <button key={k} type="button" role="radio" aria-checked={on} onClick={() => onChange(k)}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-[12.5px] font-medium transition-colors ${on ? "border-brand/40 bg-brand-soft text-brand" : "border-transparent text-muted hover:text-ink"}`}>
            <img src={n.logo} alt="" width={16} height={16} className={`shrink-0 ${n.round ? "rounded-full" : "rounded-[22%]"} ${on ? "" : "opacity-70 grayscale"}`} />
            {compact && k === "robinhood" ? "Robinhood" : n.label}
          </button>
        );
      })}
    </div>
  );
}
