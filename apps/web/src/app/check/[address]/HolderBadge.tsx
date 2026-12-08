import Link from "next/link";
import { formatUnits, parseAbi, type Address } from "viem";
import { connection } from "next/server";
import { ELYSIUM_ADDRESSES } from "@/lib/config";
import { heimClient as client } from "@/lib/heim";
import { Icon } from "@/components/Icons";

const ABI = parseAbi(["function balanceOf(address) view returns (uint256)", "function stakedOf(address) view returns (uint256)"]);
/** Same threshold the Shield API uses for the larger free quota (HEIM_HOLDER_MIN). */
const GUARDIAN = 5_000_000;
const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v.toLocaleString("en-US", { maximumFractionDigits: 0 }));

/** $HEIM held + staked by this wallet on Elysium, and the holder perks that unlocks. */
export async function HolderBadge({ address }: { address: Address }) {
  await connection();
  const holder = ELYSIUM_ADDRESSES.heimHolder;
  if (!holder) return null;
  const [total, staked] = await Promise.all([
    client.readContract({ address: holder, abi: ABI, functionName: "balanceOf", args: [address] }).catch(() => null),
    client.readContract({ address: holder, abi: ABI, functionName: "stakedOf", args: [address] }).catch(() => 0n),
  ]);
  if (total === null || total === 0n) return null;
  const t = Number(formatUnits(total, 18)), s = Number(formatUnits(staked, 18));
  const guardian = t >= GUARDIAN;
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border p-4 ${guardian ? "border-brand/40 bg-brand-soft" : "border-line bg-panel"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand-3d-168.webp" alt="" width={34} height={41} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-semibold">{guardian ? "Guardian · $HEIM holder" : "$HEIM holder"}</span>
        <span className="text-[13.5px] text-muted">{big(t)} $HEIM on Elysium{s > 0 ? ` · ${big(s)} staked` : ""}</span>
      </div>
      {guardian ? (
        <Link href={`/guardians/${address}`} className="inline-flex items-center gap-2 text-[13.5px] font-medium text-brand hover:underline"><Icon name="check" size={14} />5x free Shield checks · lower fees · share badge</Link>
      ) : (
        <Link href="/token" className="text-[13.5px] font-medium text-brand hover:underline">{big(GUARDIAN - t)} more $HEIM unlocks Guardian perks</Link>
      )}
    </div>
  );
}
