import { createPublicClient, formatUnits, getAddress, http, type Address } from "viem";
import { ELYSIUM_ADDRESSES } from "./config";
import { HEIM_DEV, heimAddress } from "./heim";
import { readStakers } from "./stakers";

const logs = createPublicClient({ transport: http(process.env.RPC_URL_ELYSIUM ?? "https://rpc.elysium.kinetiq.xyz", { timeout: 20_000, retryCount: 1 }) });
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef" as const;
/** Holding the same 5M the Shield API asks for its larger free quota (HEIM_HOLDER_MIN) makes a wallet a Guardian. */
export const GUARDIAN_MIN = 5_000_000;

/** Contracts that hold $HEIM for others: the v4 pool, staking, Montra, burn addresses. Never listed as holders. */
const NOT_HOLDERS = new Set([
  "0x0000000000000000000000000000000000000000", "0x000000000000000000000000000000000000dead",
  "0xe2e105d3f7209a9da11f83ccf3e7398a753823f1", // Uniswap v4 PoolManager
  "0x38d3ef3a06d18fa3286fb5deafe611be725fcd15", // Montra launcher
  "0x6b1216a40b65c83e9c9e18a562c446697b8cf8ec", // Montra hook
  (ELYSIUM_ADDRESSES.staking ?? "").toLowerCase(),
]);

export interface Holder { address: Address; held: number; staked: number; total: number; guardian: boolean; team: boolean }
export interface HolderBoard { holders: Holder[]; guardians: number; count: number }

/** Every $HEIM holder on Elysium (wallet balance + staked), rebuilt from Transfer events and the staking contract. */
export async function readHeimHolders(): Promise<HolderBoard | null> {
  const token = await heimAddress();
  if (!token) return null;
  const latest = await logs.getBlockNumber();
  const from = latest > 9_900_000n ? latest - 9_900_000n : 0n;
  const [found, stakers] = await Promise.all([
    logs.request({ method: "eth_getLogs", params: [{ address: token, fromBlock: `0x${from.toString(16)}`, toBlock: `0x${latest.toString(16)}`, topics: [TRANSFER] }] }) as Promise<{ topics: `0x${string}`[]; data: `0x${string}` }[]>,
    readStakers(1000).catch(() => null),
  ]);
  const bal = new Map<string, bigint>();
  for (const l of found) {
    const v = BigInt(l.data.slice(0, 66));
    const f = `0x${l.topics[1]!.slice(26)}`, t = `0x${l.topics[2]!.slice(26)}`;
    bal.set(f, (bal.get(f) ?? 0n) - v);
    bal.set(t, (bal.get(t) ?? 0n) + v);
  }
  const staked = new Map((stakers?.stakers ?? []).map((s) => [s.address.toLowerCase(), s.staked]));
  const keys = new Set([...bal.keys(), ...staked.keys()]);
  const dev = HEIM_DEV.toLowerCase();
  const holders: Holder[] = [];
  for (const k of keys) {
    if (NOT_HOLDERS.has(k)) continue;
    const held = Number(formatUnits(bal.get(k) ?? 0n, 18)), st = staked.get(k) ?? 0;
    const total = held + st;
    if (total < 1) continue;
    holders.push({ address: getAddress(k), held, staked: st, total, guardian: total >= GUARDIAN_MIN, team: k === dev });
  }
  holders.sort((a, b) => b.total - a.total);
  return { holders, guardians: holders.filter((h) => h.guardian && !h.team).length, count: holders.length };
}
