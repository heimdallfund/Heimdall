import { createPublicClient, formatUnits, http, parseAbi, toEventSelector } from "viem";
import { ELYSIUM_ADDRESSES } from "./config";
import { heimClient as client } from "./heim";

// wide log queries go to the public endpoint: it serves 10M blocks per query for one address and one topic
const logs = createPublicClient({ transport: http(process.env.RPC_URL_ELYSIUM ?? "https://rpc.elysium.kinetiq.xyz", { timeout: 15_000, retryCount: 1 }) });
const DEPLOY_BLOCK = process.env.NEXT_PUBLIC_ELYSIUM_STAKING_BLOCK ? BigInt(process.env.NEXT_PUBLIC_ELYSIUM_STAKING_BLOCK) : 19_374_098n;
const REWARD_ADDED = toEventSelector("RewardAdded(uint256,uint256)");
const REWARD_PAID = toEventSelector("RewardPaid(address,uint256)");
const DISTRIBUTED = toEventSelector("Distributed(address,uint256,uint256)");
const ABI = parseAbi(["function totalStaked() view returns (uint256)", "function rewardPerDay() view returns (uint256)", "function periodFinish() view returns (uint256)"]);

type Log = { topics: `0x${string}`[]; data: `0x${string}`; blockNumber: `0x${string}`; transactionHash: `0x${string}` };

export interface Payout { at: number; toStakers: number; toTreasury: number | null; tx: `0x${string}` }
export interface StakingStats {
  totalStaked: number;
  /** USDC per day the contract is streaming right now */
  perDay: number;
  /** end of the current 7-day stream, unix seconds */
  streamEnds: number;
  /** all USDC ever sent to stakers, and all of it claimed so far */
  distributed: number;
  claimed: number;
  /** stakers' share of every fee distribution, newest first */
  payouts: Payout[];
}

async function range() {
  const latest = await logs.getBlockNumber();
  const floor = latest > 9_900_000n ? latest - 9_900_000n : 0n;
  return { from: `0x${(DEPLOY_BLOCK > floor ? DEPLOY_BLOCK : floor).toString(16)}`, to: `0x${latest.toString(16)}` };
}

const get = (address: `0x${string}`, topic: `0x${string}`, r: { from: string; to: string }) =>
  logs.request({ method: "eth_getLogs", params: [{ address, fromBlock: r.from as `0x${string}`, toBlock: r.to as `0x${string}`, topics: [topic] }] }) as Promise<Log[]>;

/** Staking totals and payout history, read from the staking contract and the fee splitter on Elysium. */
export async function readStakingStats(): Promise<StakingStats | null> {
  const staking = ELYSIUM_ADDRESSES.staking, splitter = ELYSIUM_ADDRESSES.splitter, usdc = ELYSIUM_ADDRESSES.usdc;
  if (!staking) return null;
  const r = await range();
  const [total, perDay, ends, added, paid, dist] = await Promise.all([
    client.readContract({ address: staking, abi: ABI, functionName: "totalStaked" }),
    client.readContract({ address: staking, abi: ABI, functionName: "rewardPerDay" }).catch(() => 0n),
    client.readContract({ address: staking, abi: ABI, functionName: "periodFinish" }).catch(() => 0n),
    get(staking, REWARD_ADDED, r).catch(() => [] as Log[]),
    get(staking, REWARD_PAID, r).catch(() => [] as Log[]),
    splitter ? get(splitter, DISTRIBUTED, r).catch(() => [] as Log[]) : Promise.resolve([] as Log[]),
  ]);
  const word = (d: string, i: number) => BigInt(`0x${d.slice(2 + i * 64, 2 + (i + 1) * 64)}`);
  const u = (v: bigint) => Number(formatUnits(v, 6));
  // treasury share by tx, from the splitter's USDC distributions
  const treasury = new Map<string, number>();
  for (const l of dist) if (l.topics[1] && `0x${l.topics[1].slice(26)}`.toLowerCase() === usdc.toLowerCase()) treasury.set(l.transactionHash, u(word(l.data, 1)));
  const recent = [...added].sort((a, b) => Number(BigInt(b.blockNumber) - BigInt(a.blockNumber))).slice(0, 10);
  const times = await Promise.all(recent.map((l) => client.getBlock({ blockNumber: BigInt(l.blockNumber) }).then((b) => Number(b.timestamp)).catch(() => 0)));
  return {
    totalStaked: Number(formatUnits(total, 18)),
    perDay: u(perDay),
    streamEnds: Number(ends),
    distributed: u(added.reduce((s, l) => s + word(l.data, 0), 0n)),
    claimed: u(paid.reduce((s, l) => s + word(l.data, 0), 0n)),
    payouts: recent.map((l, i) => ({ at: times[i]!, toStakers: u(word(l.data, 0)), toTreasury: treasury.get(l.transactionHash) ?? null, tx: l.transactionHash })),
  };
}

/** Yearly rate at today's payout speed: USDC per year over the dollar value of everything staked. */
export const aprOf = (s: StakingStats, heimUsd: number | null) =>
  heimUsd && s.totalStaked > 0 && s.perDay > 0 ? (s.perDay * 365) / (s.totalStaked * heimUsd) : null;
