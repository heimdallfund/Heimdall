import { getAddress, parseAbi, type Address, type Hex } from "viem";
import { ELYSIUM_ADDRESSES, SHIELD_API_URL } from "./config";
import { heimAddress, heimClient as client } from "./heim";
import { readHeimSupply } from "./heimSupply";

/** Uniswap on Elysium: v4 StateView for the $HEIM pool, v3 factory for the USDC/WHYPE price of HYPE. */
const STATE_VIEW: Address = "0x27eD73aE0652fdCf71d6793412A7525f32bE9dfE";
const V3_FACTORY: Address = "0x1707327F626496A7b5b3872e7E4d2879Df7d7a9f";
const SV = parseAbi(["function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)"]);
const FACTORY = parseAbi(["function getPool(address,address,uint24) view returns (address)"]);
const POOL = parseAbi(["function slot0() view returns (uint160 sqrtPriceX96, int24, uint16, uint16, uint16, uint8, bool)", "function liquidity() view returns (uint128)"]);

export interface HeimMarket {
  token: Address;
  /** price in the native gas token (HYPE) */
  priceEth: number | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  holders: number | null;
  /** Montra launches straight into a Uniswap v4 pool: there is no curve, so these stay null */
  progressPct: number | null;
  graduated: boolean | null;
  staked: number | null;
  circulating: number | null;
  verdict: "ALLOW" | "WARN" | "DENY" | null;
}

/** HYPE in USD from the deepest USDC/WHYPE Uniswap v3 pool on Elysium. */
export async function hypeUsd(): Promise<number | null> {
  const usdc = ELYSIUM_ADDRESSES.usdc, whype = ELYSIUM_ADDRESSES.whype;
  const pools = await Promise.all([500, 3000, 10000, 100].map(async (fee) => {
    const p = await client.readContract({ address: V3_FACTORY, abi: FACTORY, functionName: "getPool", args: [usdc, whype, fee] }).catch(() => null);
    if (!p || /^0x0{40}$/i.test(p)) return null;
    const [liq, slot] = await Promise.all([client.readContract({ address: p, abi: POOL, functionName: "liquidity" }).catch(() => 0n), client.readContract({ address: p, abi: POOL, functionName: "slot0" }).catch(() => null)]);
    return slot ? { liq, sqrt: slot[0] } : null;
  }));
  const best = pools.filter((x): x is NonNullable<typeof x> => !!x && x.liq > 0n).sort((a, b) => (b.liq > a.liq ? 1 : -1))[0];
  if (!best) return null;
  // r = token1 per token0 in raw units; USDC has 6 decimals and WHYPE 18
  const r = (Number(best.sqrt) / 2 ** 96) ** 2;
  const usdcIs0 = BigInt(getAddress(usdc)) < BigInt(getAddress(whype));
  return usdcIs0 ? 1 / (r * 1e-12) : r * 1e12;
}

/** Live $HEIM market data on Elysium: price from its Uniswap v4 pool (Montra), holders from Token Check. */
export async function readHeimMarket(): Promise<HeimMarket | null> {
  const token = await heimAddress();
  if (!token) return null;
  type Check = { verdict: HeimMarket["verdict"]; holders?: { count: number } | null; pool?: { version?: number; address: string; pair?: string } | null };
  const [check, supply, usd] = await Promise.all([
    fetch(`${SHIELD_API_URL}/v1/token/${token}?chain=elysium`, { signal: AbortSignal.timeout(30_000), next: { revalidate: 60 } }).then((r) => (r.ok ? (r.json() as Promise<Check>) : null)).catch(() => null),
    readHeimSupply().catch(() => null),
    hypeUsd().catch(() => null),
  ]);
  let priceEth: number | null = null;
  if (check?.pool?.version === 4) {
    // the pool is against native HYPE (currency0 = 0x0), so the price is HYPE per token = 1 / (sqrtP/2^96)^2
    const slot = await client.readContract({ address: STATE_VIEW, abi: SV, functionName: "getSlot0", args: [check.pool.address as Hex] }).catch(() => null);
    if (slot && slot[0] > 0n) { const p = Number(slot[0]) / 2 ** 96; priceEth = 1 / (p * p); }
  }
  const circulating = supply ? Number(supply.circulating) : null;
  const priceUsd = priceEth !== null && usd !== null ? priceEth * usd : null;
  return {
    token, priceEth, priceUsd, marketCapUsd: priceUsd !== null && circulating !== null ? priceUsd * circulating : null,
    holders: check?.holders?.count ?? null, progressPct: null, graduated: null,
    staked: supply?.staked != null ? Number(supply.staked) : null, circulating, verdict: check?.verdict ?? null,
  };
}
