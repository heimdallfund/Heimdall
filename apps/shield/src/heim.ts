import { getAddress, pad, parseAbi, type Address, type PublicClient } from "viem";
import type { CounterStore } from "./store.js";

/**
 * $HEIM's address on Elysium, found on its own when it launches on Montra, so holder benefits switch on without a redeploy.
 * Only a launch whose Montra event names the Heimdall dev wallet as creator and whose ticker is HEIM counts: a copycat
 * from another wallet, or another token from the dev wallet, is never picked up.
 */
export const HEIM_DEV: Address = "0xa3277D68263CD8D4F91F7aD35B3f80aD954f43eD";
/** Montra's launcher on Elysium; launch event topics = [sig, token, creator, poolId]. */
const MONTRA_LAUNCHER: Address = "0x38d3ef3a06d18fa3286fb5deafe611be725fcd15";
const LAUNCHED = "0x4961817ce3ab7655aeb0a1693c07f08a5b793c56901461b33bb3753758244c6f";
/** Earlier $HEIM addresses that were retired: never picked up again. */
export const RETIRED_HEIM = new Set(["0x6e446368fd41f18edb48a8a55766802e0713bcbc", "0xe74c9ce171bf1f5a851f9dda762f023b97c7c868", "0xe93566d6ae6c60972c8f2e41f59aa14caa93471e"]);
/** The chain $HEIM lives on. */
export const HEIM_CHAIN_ID = 99901;
const TOKEN = parseAbi(["function symbol() view returns (string)"]);

/** `client` must be an Elysium client. */
export async function findHeimLaunch(client: PublicClient): Promise<Address | null> {
  const found = await client.request({
    method: "eth_getLogs",
    params: [{ address: MONTRA_LAUNCHER, fromBlock: "0x0", toBlock: "latest", topics: [LAUNCHED, null, pad(HEIM_DEV)] }],
  } as never) as { topics: `0x${string}`[] }[];
  for (const l of [...found].reverse()) {
    const token = getAddress(`0x${l.topics[1]!.slice(26)}`);
    if (RETIRED_HEIM.has(token.toLowerCase())) continue;
    const symbol = await client.readContract({ address: token, abi: TOKEN, functionName: "symbol" }).catch(() => "");
    if (symbol.replace(/^\$/, "").toUpperCase() === "HEIM") return token;
  }
  return null;
}

/** The env address if set, else the one found (kept for good once found), else a fresh look at most once a minute. */
export async function heimToken(store: CounterStore, client: PublicClient, envAddress?: string): Promise<Address | null> {
  if (envAddress) return getAddress(envAddress);
  const known = await store.fetch("heim:token:v5").catch(() => null);
  if (known) return getAddress(known);
  if ((await store.incr("heim:lookup:v5", 60).catch(() => 2)) !== 1) return null;
  const found = await findHeimLaunch(client).catch(() => null);
  if (found) await store.put("heim:token:v5", found).catch(() => {});
  return found;
}
