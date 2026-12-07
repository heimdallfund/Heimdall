import { createPublicClient, getAddress, http, pad, parseAbi, type Address } from "viem";
import { ADDRESSES, elysium } from "./config";
import { kv } from "./kv";

/**
 * $HEIM's contract address on Elysium, found on its own when the token launches on Montra.
 * Order: NEXT_PUBLIC_HEIM_ADDRESS if set; the address already found (kept in KV); otherwise a look at Montra's launcher
 * events for one created by the Heimdall dev wallet, at most once a minute. A token only counts if Montra's own launch
 * event names the dev wallet as its creator and its ticker is HEIM, so a copycat launch from another wallet, or a
 * different token from the dev wallet, is never picked up.
 */
export const HEIM_DEV: Address = "0xa3277D68263CD8D4F91F7aD35B3f80aD954f43eD";
/** Montra's launcher on Elysium (the contract a launch transaction calls). Launch event: topics = [sig, token, creator, poolId]. */
const MONTRA_LAUNCHER: Address = "0x38d3ef3a06d18fa3286fb5deafe611be725fcd15";
const LAUNCHED = "0x4961817ce3ab7655aeb0a1693c07f08a5b793c56901461b33bb3753758244c6f" as const;
const TOKEN = parseAbi(["function symbol() view returns (string)"]);
// v4: $HEIM moved to Elysium (2026-12-08); older keys hold the retired Robinhood Chain launches
const KEY = "heim:token:v4";
const CHECKED = "heim:checkedAt:v4";
/** Earlier $HEIM launches that were retired: never picked up again. */
export const RETIRED_HEIM = new Set(["0x6e446368fd41f18edb48a8a55766802e0713bcbc", "0xe74c9ce171bf1f5a851f9dda762f023b97c7c868"]);
/** The network $HEIM lives on. */
export const HEIM_CHAIN = elysium;
export const heimClient = createPublicClient({ chain: elysium, transport: http(process.env.RPC_URL_ELYSIUM ?? elysium.rpcUrls.default.http[0], { timeout: 15_000, retryCount: 1 }) });

export async function findHeimLaunch(): Promise<Address | null> {
  const found = await heimClient.request({
    method: "eth_getLogs",
    params: [{ address: MONTRA_LAUNCHER, fromBlock: "0x0", toBlock: "latest", topics: [LAUNCHED, null, pad(HEIM_DEV)] }],
  }) as { topics: `0x${string}`[] }[];
  // newest first: a relaunch replaces the one before it
  for (const l of [...found].reverse()) {
    const token = getAddress(`0x${l.topics[1]!.slice(26)}`);
    if (RETIRED_HEIM.has(token.toLowerCase())) continue;
    const symbol = await heimClient.readContract({ address: token, abi: TOKEN, functionName: "symbol" }).catch(() => "");
    if (symbol.replace(/^\$/, "").toUpperCase() === "HEIM") return token;
  }
  return null;
}

export async function heimAddress(): Promise<Address | undefined> {
  if (ADDRESSES.heim) return ADDRESSES.heim;
  try {
    const known = await kv.get(KEY);
    if (known) return getAddress(known);
    const last = Number(await kv.get(CHECKED)) || 0;
    if (Date.now() - last < 60_000) return undefined;
    await kv.set(CHECKED, String(Date.now()));
    const found = await findHeimLaunch();
    if (found) await kv.set(KEY, found);
    return found ?? undefined;
  } catch {
    return undefined;
  }
}
