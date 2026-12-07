import { BrandLogo } from "./BrandLogo";

/** A small chip on product pages that run on one network only, so visitors coming from Elysium are not confused. */
export function NetworkNote({ network = "robinhood", note }: { network?: "robinhood" | "elysium"; note?: string }) {
  const label = network === "elysium" ? "Runs on Elysium" : "Runs on Robinhood Chain";
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-sm border border-line bg-panel py-1 pl-1 pr-3 text-[13px] font-medium text-ink/80">
      <BrandLogo name={network} size={20} />
      {label}
      {note && <span className="font-normal text-muted">· {note}</span>}
    </span>
  );
}
