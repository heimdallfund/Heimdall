import { createPublicClient, encodeAbiParameters, encodeFunctionData, getAddress, http, maxUint256, parseAbi, parseAbiItem, toHex, type Address, type Hex, type PublicClient } from "viem";
import { assessHooks } from "./v4hooks.js";
import { dex } from "./dex.js";
import { isBlocklisted, blocklistEntries } from "./blocklist.js";
import { fakeTokenCheck } from "./impersonation.js";
import { parseLogs, decodeRevert, probeReceivedToken, STRANGER, type RawLog } from "./simulate.js";
import type { Finding, Verdict } from "./types.js";
import { detectLaunch, LAUNCHPAD_HOOKS, type Launch } from "./launchpad.js";
import { memecoinSignals, type Holders } from "./memecoin.js";
import { eachWindow } from "./windowlogs.js";
import { isKlikPlatform } from "./devhistory.js";
import { BUYER as DEEP_BUYER, deepTests, type Powers, type Route } from "./powers.js";
import { liquidityFindings, v3Liquidity, v4Liquidity, type Liquidity } from "./lp.js";

/**
 * Token Check: is a token safe to buy? Finds its Uniswap v3 pool against WETH, then simulates on the current chain
 * state, with a throwaway buyer that is given 1 ETH for the simulation only:
 *   buy → transfer → approve + sell back, and whether a stranger or the owner can pull the tokens out of the wallet.
 * Taxes are measured from the Transfer events (what left the pool vs what arrived), so no price quote is needed.
 */
export const UNISWAP_V3_FACTORY: Address = getAddress("0x1f7d7550b1b028f7571e69a784071f0205fd2efa");
export const SWAP_ROUTER_02: Address = getAddress("0xcaf681a66d020601342297493863e78c959e5cb2");
export const WETH: Address = getAddress("0x0bd7d308f8e1639fab988df18a8011f41eacad73");
const FEES = [100, 500, 3000, 10000] as const;
const BUYER: Address = getAddress("0xb0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0");
const BUY_WEI = 10n ** 15n; // 0.001 ETH: small enough to fit any pool, large enough to measure a tax

const FACTORY_ABI = parseAbi(["function getPool(address,address,uint24) view returns (address)"]);
const POOL_ABI = parseAbi(["function liquidity() view returns (uint128)"]);
const ERC20 = parseAbi([
  "function symbol() view returns (string)", "function name() view returns (string)", "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)", "function owner() view returns (address)",
  "function approve(address,uint256) returns (bool)", "function transfer(address,uint256) returns (bool)",
]);
const ROUTER_ABI = parseAbi(["function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) payable returns (uint256)"]);

const PERMIT2: Address = getAddress("0x000000000022d473030f116ddee9f6b43ac78ba3");
const NATIVE: Address = "0x0000000000000000000000000000000000000000";
/** The public RPC serves wide log queries (10M blocks each); paid RPCs on free plans often allow only a few blocks. */
export const logsClient = dex().logs;
const INITIALIZE = parseAbiItem("event Initialize(bytes32 indexed id, address indexed currency0, address indexed currency1, uint24 fee, int24 tickSpacing, address hooks, uint160 sqrtPriceX96, int24 tick)");
type V4Key = { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address };
const v4Caches = new WeakMap<PublicClient, Map<string, { at: number; pool: (V4Key & { id: Hex; liquidity: bigint; block: bigint }) | null }>>();

/** The deepest Uniswap v4 pool of a token against ETH or WETH, found from PoolManager Initialize events. */
async function findV4Pool(client: PublicClient, token: Address, logs: PublicClient = dex().logs) {
  const k = token.toLowerCase();
  let v4Cache = v4Caches.get(logs);
  if (!v4Cache) v4Caches.set(logs, (v4Cache = new Map()));
  const hit = v4Cache.get(k);
  if (hit && Date.now() - hit.at < 600_000) return hit.pool;
  const head = await logs.getBlockNumber().catch(() => 0n);
  // Only pools against ETH or WETH matter, and v4 sorts the two currencies: native ETH (0x0) is always currency0,
  // and WETH sits on whichever side its address sorts to. Two exact filters, so the RPC matches on both topics.
  // (One value per topic: the public RPC caps OR-lists of topics at 100k blocks, single values at 10M.)
  const filters = [{ currency0: NATIVE, currency1: token }, BigInt(token) > BigInt(dex().weth) ? { currency0: dex().weth, currency1: token } : { currency0: token, currency1: dex().weth }];
  const stats = { failed: 0 };
  // a slow log service must not hold the report for a minute: past 20 s the search counts as failed (shown as not simulated)
  const found = await Promise.race([
    eachWindow(head, 10_000_000n, async (from, to) => (await Promise.all(filters.map((args) =>
      logs.getLogs({ address: dex().poolManager, event: INITIALIZE, args: args as never, fromBlock: from, toBlock: to })))).flat(), 3, 1n, stats),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error("pool search timed out")), 20_000)),
  ]);
  // nothing found while part of the history could not be read: unknown, not "no pool" (and not cached)
  if (!found.length && stats.failed) throw new Error(`pool search incomplete: ${stats.failed} block ranges unread`);
  const pair = (l: (typeof found)[number]) => (l.args.currency0!.toLowerCase() === k ? l.args.currency1! : l.args.currency0!).toLowerCase();
  // pools against ETH or WETH, newest first; spam pools are common, so only the 25 newest are measured
  const cands = found.filter((l) => [NATIVE.toLowerCase(), dex().weth.toLowerCase()].includes(pair(l))).sort((a, b) => Number((b.blockNumber ?? 0n) - (a.blockNumber ?? 0n))).slice(0, 25);
  const SV = parseAbi(["function getLiquidity(bytes32 poolId) view returns (uint128)"]);
  // one multicall instead of 25 calls: paid RPC plans throttle bursts, and a dropped read made a deep pool look empty
  type Res = { status: string; result?: bigint };
  const one = (l: (typeof cands)[number]): Promise<Res> => client.readContract({ address: dex().stateView, abi: SV, functionName: "getLiquidity", args: [l.args.id!] }).then((result) => ({ status: "success", result }), () => ({ status: "failure" }));
  const viaMulticall = (c: PublicClient) => (async () => c.multicall({ contracts: cands.map((l) => ({ address: dex().stateView, abi: SV, functionName: "getLiquidity", args: [l.args.id!] })) as never, allowFailure: true }) as Promise<Res[]>)()
    .catch(() => [] as Res[]);
  const okAll = (r: Res[]) => r.length === cands.length && r.some((x) => x.status === "success");
  // the main RPC first, then the log RPC, then one read per pool: a failed read must not make a deep pool look empty
  let liq: Res[] = await viaMulticall(client);
  if (!okAll(liq)) liq = await viaMulticall(logs);
  if (!okAll(liq)) liq = await Promise.all(cands.map(one));
  const measured = cands.map((l, i) => ({ l, liquidity: liq[i]?.status === "success" ? (liq[i]!.result ?? 0n) : 0n }));
  // launchpad pools (Klik and others) start with one-sided liquidity above the price: zero in range until the first buy,
  // so with no pool in range the newest one is still tried
  const best = measured.filter((m) => m.liquidity > 0n).sort((a, b) => (b.liquidity > a.liquidity ? 1 : -1))[0] ?? measured[0];
  const pool = best ? { id: best.l.args.id!, currency0: getAddress(best.l.args.currency0!), currency1: getAddress(best.l.args.currency1!), fee: Number(best.l.args.fee), tickSpacing: Number(best.l.args.tickSpacing), hooks: getAddress(best.l.args.hooks!), liquidity: best.liquidity, block: best.l.blockNumber ?? 1n } : null;
  if (v4Cache.size > 2_000) v4Cache.delete(v4Cache.keys().next().value!);
  v4Cache.set(k, { at: Date.now(), pool });
  return pool;
}

const KEY_T = { type: "tuple", components: [{ name: "currency0", type: "address" }, { name: "currency1", type: "address" }, { name: "fee", type: "uint24" }, { name: "tickSpacing", type: "int24" }, { name: "hooks", type: "address" }] } as const;
const UR_EXECUTE = parseAbi(["function execute(bytes commands, bytes[] inputs, uint256 deadline)"]);
/** Universal Router V4_SWAP: SWAP_EXACT_IN_SINGLE, SETTLE_ALL the input, TAKE_ALL the output. */
function v4SwapData(key: V4Key, zeroForOne: boolean, amountIn: bigint): Hex {
  const swap = encodeAbiParameters([{ type: "tuple", components: [{ name: "poolKey", ...KEY_T }, { name: "zeroForOne", type: "bool" }, { name: "amountIn", type: "uint128" }, { name: "amountOutMinimum", type: "uint128" }, { name: "hookData", type: "bytes" }] }], [{ poolKey: key, zeroForOne, amountIn, amountOutMinimum: 0n, hookData: "0x" }]);
  const [cin, cout] = zeroForOne ? [key.currency0, key.currency1] : [key.currency1, key.currency0];
  const settle = encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [cin, amountIn]);
  const take = encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [cout, 0n]);
  const input = encodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], ["0x060c0f", [swap, settle, take]]);
  return encodeFunctionData({ abi: UR_EXECUTE, functionName: "execute", args: ["0x10", [input], 4_000_000_000n] });
}
const PERMIT2_APPROVE = parseAbi(["function approve(address token, address spender, uint160 amount, uint48 expiration)"]);
const WETH_DEPOSIT = parseAbi(["function deposit() payable"]);

export interface TokenCheck {
  token: Address;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  totalSupply: string | null;
  owner: Address | null;
  verdict: Verdict;
  riskScore: number;
  findings: Finding[];
  pool: { version: 3 | 4; address: Address | Hex; fee: number; pair: "WETH" | "ETH" | "WHYPE" | "HYPE"; liquidity: string; hooks?: Address } | null;
  /** The launchpad the token came from, its dev wallet, and whether it still trades on the launchpad's bonding curve. */
  launch: Launch | null;
  /** Who holds the supply: top holders, the dev's share, launch-block buyers. Null when it could not be read. */
  holders: Holders | null;
  /** What the owner can do to holders, each tested in the simulation. Null for known tokens and when not tested. */
  powers?: Powers | null;
  /** Pool depth and who can pull the liquidity. */
  liquidity?: Liquidity | null;
  buy: { ok: boolean; taxPct: number | null; reason?: string } | null;
  sell: { ok: boolean; taxPct: number | null; reason?: string } | null;
  transfer: { ok: boolean; taxPct: number | null; reason?: string } | null;
  pullableBy: ("anyone" | "owner")[];
  checkedAt: number;
}

const pct = (sent: bigint, got: bigint) => (sent > 0n ? Math.max(0, Number(((sent - got) * 10_000n) / sent) / 100) : null);

async function findPool(client: PublicClient, token: Address) {
  const pools = await Promise.all(FEES.map(async (fee) => {
    const address = await client.readContract({ address: dex().v3Factory, abi: FACTORY_ABI, functionName: "getPool", args: [dex().weth, token, fee] }).catch(() => undefined);
    if (!address || /^0x0{40}$/i.test(address)) return null;
    const liquidity = await client.readContract({ address, abi: POOL_ABI, functionName: "liquidity" }).catch(() => 0n);
    return { address: getAddress(address), fee, liquidity };
  }));
  return pools.filter((p): p is NonNullable<typeof p> => !!p && p.liquidity > 0n).sort((a, b) => (b.liquidity > a.liquidity ? 1 : -1))[0] ?? null;
}

async function sim(client: PublicClient, calls: { from: Address; to: Address; data: Hex; value?: bigint }[]) {
  const res: any = await client.request({
    method: "eth_simulateV1" as any,
    params: [{
      blockStateCalls: [{ stateOverrides: { [BUYER]: { balance: toHex(10n ** 18n) } }, calls: calls.map((c) => ({ from: c.from, to: c.to, data: c.data, value: toHex(c.value ?? 0n) })) }],
      traceTransfers: true, validation: false,
    }, "latest"] as any,
  });
  return (res?.[0]?.calls ?? []) as { status: string; logs?: RawLog[]; returnData?: Hex; error?: { data?: Hex; message?: string } }[];
}

/**
 * Every simulation of one check runs on the same block. Each test measures a buy in one simulation and sells that
 * amount in the next; if a new block lands in between and the price moves, the second buy returns fewer tokens and
 * the sell of the measured amount fails, which looked like a honeypot.
 */
function pinClient(client: PublicClient, n: bigint): PublicClient {
  const tag = toHex(n);
  return new Proxy(client, {
    get(t, p, r) {
      if (p === "request") return (args: { method: string; params?: unknown[] }, o?: unknown) =>
        t.request((args.method === "eth_simulateV1" && Array.isArray(args.params) ? { ...args, params: [args.params[0], tag] } : args) as never, o as never);
      if (p === "getBlock") return (a?: Parameters<PublicClient["getBlock"]>[0]) => t.getBlock(a ?? { blockNumber: n });
      return Reflect.get(t, p, r);
    },
  });
}

export async function tokenCheck(rawClient: PublicClient, raw: Address, now = Date.now(), logs: PublicClient = dex().logs, extras: { smartCount?: (wallets: string[]) => Promise<number> } = {}): Promise<TokenCheck> {
  const head = typeof rawClient.getBlockNumber === "function" ? await rawClient.getBlockNumber().catch(() => null) : null;
  const client = head ? pinClient(rawClient, head) : rawClient;
  const token = getAddress(raw);
  const F: Finding[] = [];
  const add = (code: string, severity: Finding["severity"], message: string) => F.push({ code, severity, message });
  const read = <T>(functionName: "symbol" | "name" | "decimals" | "totalSupply" | "owner") =>
    client.readContract({ address: token, abi: ERC20, functionName } as never).then((v) => v as T).catch(() => null);

  const [code, symbol, name, decimals, supply, owner, pool, fake, detected] = await Promise.all([
    client.getCode({ address: token }).catch(() => undefined),
    read<string>("symbol"), read<string>("name"), read<number>("decimals"), read<bigint>("totalSupply"), read<Address>("owner"),
    findPool(client, token),
    fakeTokenCheck(client, token).catch(() => undefined),
    detectLaunch(client, token).catch(() => null),
  ]);
  // Klik deploys most tokens from its own launcher account: that address is the platform, not the token's dev
  let launch = detected;
  if (launch?.launchpad === "Klik" && launch.dev && await isKlikPlatform(client, logs, launch.dev).catch(() => false)) launch = { ...launch, dev: null };
  const out: TokenCheck = {
    token, symbol, name, decimals: decimals === null ? null : Number(decimals), totalSupply: supply === null ? null : supply.toString(),
    owner: owner && !/^0x0{40}$/i.test(owner) ? getAddress(owner) : null,
    verdict: "ALLOW", riskScore: 0, findings: F, pool: null, buy: null, sell: null, transfer: null, pullableBy: [], checkedAt: now,
    launch, holders: null,
  };

  if (!code || code === "0x") {
    add("NOT_A_CONTRACT", "deny", "There is no contract at this address, so it is not a token.");
    return finish(out);
  }
  // holder and dev signals run beside the trade simulations; known tokens (USDG, stocks) skip them
  const sigT0 = Date.now();
  const signals = dex().tokens[token.toLowerCase()] ? Promise.resolve(null) : memecoinSignals(client, logs, token, { supply, decimals, launch, pool: pool?.address ?? null, smartCount: extras.smartCount }).catch(() => null);
  // deeper tests (owner powers, time-locked and size-limited selling, liquidity owners) run beside the main ones
  type Extra = { findings: Finding[]; powers: Powers | null; liquidity: Liquidity | null };
  let extra: Promise<Extra> = Promise.resolve({ findings: [], powers: null, liquidity: null });
  const startExtra = (route: Route | null, liq: Promise<Liquidity | null> = Promise.resolve(null)) => {
    if (dex().tokens[token.toLowerCase()]) return;
    const t0 = Date.now(), lap: Record<string, number> = {};
    const timed = <T,>(k: string, p: Promise<T>) => p.finally(() => { lap[k] = Date.now() - t0; });
    // time budgets: a slow RPC must not hold the whole report; a test that runs out shows as not tested
    const within = <T,>(ms: number, p: Promise<T>) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
    extra = Promise.all([timed("deep", within(25_000, deepTests(client, token, code!, out.owner, route))).catch(() => null), timed("lp", within(15_000, liq)).catch(() => null)])
      .finally(() => { if (Date.now() - t0 > 8_000) console.log(JSON.stringify({ level: "info", path: "tokencheck", token, slow: lap })); })
      .then(([d, l]) => ({ findings: [...(d?.findings ?? []), ...(l ? liquidityFindings(l, launch?.dev ?? null) : [])], powers: d?.powers ?? null, liquidity: l }));
  };
  const done = async (r: TokenCheck | Promise<TokenCheck>) => {
    const res = await r;
    const mainMs = Date.now() - sigT0;
    // holders and the dev's record get the same kind of budget as the deep tests: past it, the report goes out without them
    const timedSignals = signals.finally(() => { const ms = Date.now() - sigT0; if (ms > 8_000) console.log(JSON.stringify({ level: "info", path: "tokencheck", token, holdersMs: ms })); });
    const budget = Math.max(5_000, 25_000 - (Date.now() - sigT0));
    const [m, x] = await Promise.all([Promise.race([timedSignals, new Promise<null>((r) => setTimeout(() => r(null), budget))]).catch(() => null), extra]);
    if (mainMs > 8_000) console.log(JSON.stringify({ level: "info", path: "tokencheck", token, mainMs }));
    if (m) { res.holders = m.holders; res.findings.push(...m.findings); }
    res.powers = x.powers; res.liquidity = x.liquidity; res.findings.push(...x.findings);
    // a launchpad's own fee hook is shared by every token it launched: a fact about the launchpad, not this token's dev
    const hook = res.pool?.hooks?.toLowerCase();
    if (hook && LAUNCHPAD_HOOKS[hook]) for (const f of res.findings) {
      if (f.code === "HOOK_TAKES_DELTA") {
        f.severity = "info";
        f.message = `Trades go through ${LAUNCHPAD_HOOKS[hook]}'s fee hook, shared by all its tokens. It sets the swap fee; the simulated amounts above include it.`;
      } else if (f.code === "HOOK_DYNAMIC_FEE") {
        f.severity = "info";
        f.message = `${LAUNCHPAD_HOOKS[hook]} sets the pool fee through its own hook, the same for every token it launched. The simulated buy and sell above paid it.`;
      }
    }
    return finish(res);
  };
  if (dex().tokens[token.toLowerCase()]) add("KNOWN_TOKEN", "info", `This is the real ${dex().tokens[token.toLowerCase()]!.symbol}.`);
  if (symbol === null || decimals === null) add("NOT_ERC20", "warn", "The contract does not answer symbol() or decimals(), so wallets cannot treat it as a normal token.");
  if (isBlocklisted(token)) {
    const e = blocklistEntries().find((b) => b.address.toLowerCase() === token.toLowerCase());
    add("BLOCKLISTED_CONTRACT", "deny", `On the Heimdall blocklist${e?.label ? `: ${e.label}` : ""}.`);
  }
  if (fake) {
    if (fake.by === "symbol") add("FAKE_TOKEN", "deny", `Calls itself ${fake.symbol}, but the real ${fake.symbol} is ${fake.real}.`);
    else add("FAKE_TOKEN", "warn", `Uses the name of ${fake.symbol} but is not the real ${fake.symbol} (${fake.real}).`);
  }
  if (out.owner) add("HAS_OWNER", "info", `Has an owner (${out.owner}) who may hold special powers over the contract.`);

  if (launch) {
    const where = launch.graduated === false ? `still on its ${launch.launchpad} bonding curve${launch.progressPct === null ? "" : ` (${launch.progressPct.toFixed(1)}% to graduation)`}` : launch.graduated ? `graduated from ${launch.launchpad}` : `launched on ${launch.launchpad}`;
    add("LAUNCHPAD", "info", `Memecoin ${where}${launch.dev ? `, launched by ${launch.dev}` : ""}.`);
  }
  if (launch?.simulate === "ponsV2" && launch.curve) {
    startExtra(launch.pairToken ? null : curveRoute(token, launch.curve));
    return done(finishCurve(client, out, token, launch.curve, add, launch.pairToken));
  }
  if (launch?.model === "curve" && launch.graduated === false) {
    startExtra(null);
    add("CURVE_NOT_SIMULATED", "warn", `Still trades on the ${launch.launchpad} bonding curve, which Heimdall cannot simulate yet: whether it can be sold back was not tested.`);
    return done(out);
  }
  if (!pool) {
    let searchFailed = false;
    const v4 = await findV4Pool(client, token, logs).catch((e) => { searchFailed = true; console.log(JSON.stringify({ level: "warn", path: "tokencheck", token, v4SearchError: String((e as Error)?.message ?? e).slice(0, 200) })); return null; });
    if (searchFailed) {
      startExtra(null);
      add("SIM_UNAVAILABLE", "warn", "Could not search the Uniswap v4 pools right now (the chain's log service did not answer), so buying and selling were not tested. Try again in a minute.");
      return done(out);
    }
    if (v4) {
      startExtra(v4Route(token, v4), v4Liquidity(client, logs, v4.id, v4.block));
      return done(finishV4(client, out, token, v4, add));
    }
    startExtra(null);
    add("NO_POOL", "warn", `No Uniswap v3 or v4 pool against ${dex().native} or ${dex().wrapped} with liquidity: it cannot be bought or sold there, and the buy and sell could not be simulated.`);
    return done(out);
  }
  out.pool = { version: 3, address: pool.address, fee: pool.fee, pair: dex().wrapped, liquidity: pool.liquidity.toString() };
  startExtra(v3Route(token, pool), v3Liquidity(client, logs, pool.address));

  // Buy
  const buyData = encodeFunctionData({ abi: ROUTER_ABI, functionName: "exactInputSingle", args: [{ tokenIn: dex().weth, tokenOut: token, fee: pool.fee, recipient: BUYER, amountIn: BUY_WEI, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }] });
  const buyCall = { from: BUYER, to: dex().swapRouter02, data: buyData, value: BUY_WEI };
  let bought = 0n;
  try {
    const [b] = await sim(client, [buyCall]);
    if (!b || b.status !== "0x1") {
      out.buy = { ok: false, taxPct: null, reason: decodeRevert(b?.error?.data ?? b?.returnData, b?.error?.message) };
      add("BUY_FAILS", "deny", `Buying reverts: ${out.buy.reason}.`);
      return done(out);
    }
    const tr = parseLogs(b.logs ?? []).transfers.filter((t) => t.asset.toLowerCase() === token.toLowerCase());
    const fromPool = tr.filter((t) => t.from.toLowerCase() === pool.address.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
    bought = tr.filter((t) => t.to.toLowerCase() === BUYER.toLowerCase()).reduce((a, t) => a + t.amount, 0n) - tr.filter((t) => t.from.toLowerCase() === BUYER.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
    out.buy = { ok: true, taxPct: pct(fromPool, bought > 0n ? bought : 0n) };
    if (bought <= 0n) { add("VANISHING_TOKEN", "deny", "The buy goes through, but the tokens do not stay in the buyer's wallet."); return done(out); }
    taxFinding(add, "BUY", out.buy.taxPct);
  } catch (e) {
    add("SIM_UNAVAILABLE", "warn", `Could not simulate: ${(e as Error).message.split("\n")[0]}.`);
    return done(out);
  }

  // Sell, transfer and backdoors, each after the same buy
  const sellAmount = bought;
  const approve = { from: BUYER, to: token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [dex().swapRouter02, maxUint256] }) };
  const sellData = encodeFunctionData({ abi: ROUTER_ABI, functionName: "exactInputSingle", args: [{ tokenIn: token, tokenOut: dex().weth, fee: pool.fee, recipient: BUYER, amountIn: sellAmount, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }] });
  const transferCall = { from: BUYER, to: token, data: encodeFunctionData({ abi: ERC20, functionName: "transfer", args: [STRANGER, sellAmount] }) };
  const [sellRes, transferRes, deep] = await Promise.all([
    sim(client, [buyCall, approve, { from: BUYER, to: dex().swapRouter02, data: sellData }]).catch(() => null),
    sim(client, [buyCall, transferCall]).catch(() => null),
    probeReceivedToken(client, { chainId: dex().chainId, from: BUYER, to: dex().swapRouter02, data: buyData, value: BUY_WEI, overrides: { [BUYER]: { balance: toHex(10n ** 18n) } } }, token, sellAmount),
  ]);

  const s = sellRes?.[2];
  if (s) {
    if (s.status !== "0x1") {
      out.sell = { ok: false, taxPct: null, reason: decodeRevert(s.error?.data ?? s.returnData, s.error?.message) };
      add("HONEYPOT", "deny", `Buying works but selling reverts (${out.sell.reason}). This is a honeypot.`);
    } else {
      const tr = parseLogs(s.logs ?? []).transfers.filter((t) => t.asset.toLowerCase() === token.toLowerCase());
      const toPool = tr.filter((t) => t.to.toLowerCase() === pool.address.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
      out.sell = { ok: true, taxPct: pct(sellAmount, toPool) };
      taxFinding(add, "SELL", out.sell.taxPct);
    }
  }
  const t = transferRes?.[1];
  if (t) {
    if (t.status !== "0x1") {
      out.transfer = { ok: false, taxPct: null, reason: decodeRevert(t.error?.data ?? t.returnData, t.error?.message) };
      add("TRANSFER_BLOCKED", "deny", `Tokens cannot be sent to another wallet after buying (${out.transfer.reason}).`);
    } else {
      const got = parseLogs(t.logs ?? []).transfers.filter((x) => x.asset.toLowerCase() === token.toLowerCase() && x.to.toLowerCase() === STRANGER.toLowerCase()).reduce((a, x) => a + x.amount, 0n);
      out.transfer = { ok: true, taxPct: pct(sellAmount, got) };
      taxFinding(add, "TRANSFER", out.transfer.taxPct);
    }
  }
  out.pullableBy = deep.pulledBy.map((a) => (a.toLowerCase() === STRANGER.toLowerCase() ? "anyone" : "owner"));
  if (out.pullableBy.length) add("ALLOWANCE_BYPASS", "deny", `${out.pullableBy.includes("anyone") ? "Anyone" : "The owner"} can take the tokens out of a holder's wallet without an approval: what you buy can be clawed back.`);
  return done(out);
}

/** Buy and sell through the Universal Router on a v4 pool, then the same transfer and clawback tests. */
async function finishV4(client: PublicClient, out: TokenCheck, token: Address, p: V4Key & { id: Hex; liquidity: bigint }, add: (c: string, s: Finding["severity"], m: string) => void): Promise<TokenCheck> {
  const native = p.currency0.toLowerCase() === NATIVE.toLowerCase() || p.currency1.toLowerCase() === NATIVE.toLowerCase();
  const pairToken = native ? NATIVE : dex().weth;
  out.pool = { version: 4, address: p.id, fee: p.fee, pair: native ? dex().native : dex().wrapped, liquidity: p.liquidity.toString(), hooks: p.hooks };
  F_push(out, await assessHooks(client, [{ currency0: p.currency0, currency1: p.currency1, fee: p.fee, hooks: p.hooks }]));
  const key: V4Key = { currency0: p.currency0, currency1: p.currency1, fee: p.fee, tickSpacing: p.tickSpacing, hooks: p.hooks };
  const buyZeroForOne = p.currency0.toLowerCase() === pairToken.toLowerCase();
  const ERC = parseAbi(["function approve(address,uint256) returns (bool)", "function transfer(address,uint256) returns (bool)"]);
  // with WETH as the pair, the buyer wraps ETH and lets Permit2 and the router spend it first
  const prep = native ? [] : [
    { from: BUYER, to: dex().weth, data: encodeFunctionData({ abi: WETH_DEPOSIT, functionName: "deposit" }), value: BUY_WEI },
    { from: BUYER, to: dex().weth, data: encodeFunctionData({ abi: ERC, functionName: "approve", args: [PERMIT2, maxUint256] }) },
    { from: BUYER, to: PERMIT2, data: encodeFunctionData({ abi: PERMIT2_APPROVE, functionName: "approve", args: [dex().weth, dex().universalRouter, (1n << 160n) - 1n, 281474976710655] }) },
  ];
  const buyCall = { from: BUYER, to: dex().universalRouter, data: v4SwapData(key, buyZeroForOne, BUY_WEI), value: native ? BUY_WEI : 0n };
  let bought = 0n;
  try {
    const res = await sim(client, [...prep, buyCall]);
    const b = res[prep.length];
    if (!b || b.status !== "0x1") {
      // a v4 buy can fail for reasons that are not the token's (route, hook data), so it is a warning here
      out.buy = { ok: false, taxPct: null, reason: decodeRevert(b?.error?.data ?? b?.returnData, b?.error?.message) };
      add("BUY_FAILS", "warn", `Buying through the Uniswap v4 pool reverts: ${out.buy.reason}.`);
      return finish(out);
    }
    const tr = parseLogs(b.logs ?? []).transfers.filter((t) => t.asset.toLowerCase() === token.toLowerCase());
    const fromPm = tr.filter((t) => t.from.toLowerCase() === dex().poolManager.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
    bought = tr.filter((t) => t.to.toLowerCase() === BUYER.toLowerCase()).reduce((a, t) => a + t.amount, 0n) - tr.filter((t) => t.from.toLowerCase() === BUYER.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
    out.buy = { ok: true, taxPct: pct(fromPm, bought > 0n ? bought : 0n) };
    if (bought <= 0n) { add("VANISHING_TOKEN", "deny", "The buy goes through, but the tokens do not stay in the buyer's wallet."); return finish(out); }
    taxFinding(add, "BUY", out.buy.taxPct);
  } catch (e) {
    add("SIM_UNAVAILABLE", "warn", `Could not simulate: ${(e as Error).message.split("\n")[0]}.`);
    return finish(out);
  }
  const before = [...prep, buyCall];
  const sellCalls = [
    { from: BUYER, to: token, data: encodeFunctionData({ abi: ERC, functionName: "approve", args: [PERMIT2, maxUint256] }) },
    { from: BUYER, to: PERMIT2, data: encodeFunctionData({ abi: PERMIT2_APPROVE, functionName: "approve", args: [token, dex().universalRouter, (1n << 160n) - 1n, 281474976710655] }) },
    { from: BUYER, to: dex().universalRouter, data: v4SwapData(key, !buyZeroForOne, bought) },
  ];
  const [sellRes, transferRes, deep] = await Promise.all([
    sim(client, [...before, ...sellCalls]).catch(() => null),
    sim(client, [...before, { from: BUYER, to: token, data: encodeFunctionData({ abi: ERC, functionName: "transfer", args: [STRANGER, bought] }) }]).catch(() => null),
    native ? probeReceivedToken(client, { chainId: dex().chainId, from: BUYER, to: dex().universalRouter, data: buyCall.data, value: BUY_WEI, overrides: { [BUYER]: { balance: toHex(10n ** 18n) } } }, token, bought) : Promise.resolve({ pulledBy: [] as Address[] }),
  ]);
  const s = sellRes?.[before.length + 2];
  if (s) {
    if (s.status !== "0x1") {
      out.sell = { ok: false, taxPct: null, reason: decodeRevert(s.error?.data ?? s.returnData, s.error?.message) };
      add("HONEYPOT", "deny", `Buying works but selling reverts (${out.sell.reason}). This is a honeypot.`);
    } else {
      const toPm = parseLogs(s.logs ?? []).transfers.filter((t) => t.asset.toLowerCase() === token.toLowerCase() && t.to.toLowerCase() === dex().poolManager.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
      out.sell = { ok: true, taxPct: pct(bought, toPm) };
      taxFinding(add, "SELL", out.sell.taxPct);
    }
  }
  const t = transferRes?.[before.length];
  if (t) {
    if (t.status !== "0x1") {
      out.transfer = { ok: false, taxPct: null, reason: decodeRevert(t.error?.data ?? t.returnData, t.error?.message) };
      add("TRANSFER_BLOCKED", "deny", `Tokens cannot be sent to another wallet after buying (${out.transfer.reason}).`);
    } else {
      const got = parseLogs(t.logs ?? []).transfers.filter((x) => x.asset.toLowerCase() === token.toLowerCase() && x.to.toLowerCase() === STRANGER.toLowerCase()).reduce((a, x) => a + x.amount, 0n);
      out.transfer = { ok: true, taxPct: pct(bought, got) };
      taxFinding(add, "TRANSFER", out.transfer.taxPct);
    }
  }
  out.pullableBy = deep.pulledBy.map((a) => (a.toLowerCase() === STRANGER.toLowerCase() ? "anyone" : "owner"));
  if (out.pullableBy.length) add("ALLOWANCE_BYPASS", "deny", `${out.pullableBy.includes("anyone") ? "Anyone" : "The owner"} can take the tokens out of a holder's wallet without an approval: what you buy can be clawed back.`);
  return finish(out);
}

/**
 * Pons V2 bonding curve: buy with ETH, then transfer and sell back (after an approval), exactly as a trader would.
 * The curve emits nothing Heimdall depends on: amounts come from the token's Transfer events.
 */
const PONS_CURVE = parseAbi(["function buy(uint256 ethIn, uint256 minTokensOut, address to) payable returns (uint256)", "function sell(uint256 tokensIn, uint256 minEthOut, address to) returns (uint256)"]);
async function finishCurve(client: PublicClient, out: TokenCheck, token: Address, curve: Address, add: (c: string, s: Finding["severity"], m: string) => void, pair?: Address): Promise<TokenCheck> {
  // a curve priced in another token: the buyer first gets that token with ETH (its own Pons curve, or a Uniswap v3 pool)
  let prep: { from: Address; to: Address; data: Hex; value?: bigint }[] = [];
  let pairIn = BUY_WEI;
  if (pair) {
    const got = await acquire(client, pair).catch(() => null);
    if (!got) {
      add("CURVE_NOT_SIMULATED", "warn", `The curve is priced in another token (${pair}) that Heimdall could not buy in the simulation, so buying and selling were not tested.`);
      return out;
    }
    prep = [...got.calls, { from: BUYER, to: pair, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [curve, maxUint256] }) }];
    pairIn = got.amount;
  }
  const buyCall = { from: BUYER, to: curve, data: encodeFunctionData({ abi: PONS_CURVE, functionName: "buy", args: [pairIn, 0n, BUYER] }), value: pair ? 0n : BUY_WEI };
  let bought = 0n;
  try {
    const all = await sim(client, [...prep, buyCall]);
    const b = all[prep.length];
    if (!b || b.status !== "0x1") {
      out.buy = { ok: false, taxPct: null, reason: decodeRevert(b?.error?.data ?? b?.returnData, b?.error?.message) };
      add("BUY_FAILS", "deny", `Buying on the bonding curve reverts: ${out.buy.reason}.`);
      return out;
    }
    const tr = parseLogs(b.logs ?? []).transfers.filter((t) => t.asset.toLowerCase() === token.toLowerCase());
    const fromCurve = tr.filter((t) => t.from.toLowerCase() === curve.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
    bought = tr.filter((t) => t.to.toLowerCase() === BUYER.toLowerCase()).reduce((a, t) => a + t.amount, 0n) - tr.filter((t) => t.from.toLowerCase() === BUYER.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
    out.buy = { ok: true, taxPct: pct(fromCurve, bought > 0n ? bought : 0n) };
    if (bought <= 0n) { add("VANISHING_TOKEN", "deny", "The buy goes through, but the tokens do not stay in the buyer's wallet."); return out; }
    taxFinding(add, "BUY", out.buy.taxPct);
  } catch (e) {
    add("SIM_UNAVAILABLE", "warn", `Could not simulate: ${(e as Error).message.split("\n")[0]}.`);
    return out;
  }
  const approve = { from: BUYER, to: token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [curve, maxUint256] }) };
  const sellCall = { from: BUYER, to: curve, data: encodeFunctionData({ abi: PONS_CURVE, functionName: "sell", args: [bought, 0n, BUYER] }) };
  const transferCall = { from: BUYER, to: token, data: encodeFunctionData({ abi: ERC20, functionName: "transfer", args: [STRANGER, bought] }) };
  const [sellRes, transferRes, deep] = await Promise.all([
    sim(client, [...prep, buyCall, approve, sellCall]).catch(() => null),
    sim(client, [...prep, buyCall, transferCall]).catch(() => null),
    pair ? Promise.resolve({ pulledBy: [] as Address[] }) : probeReceivedToken(client, { chainId: dex().chainId, from: BUYER, to: curve, data: buyCall.data, value: BUY_WEI, overrides: { [BUYER]: { balance: toHex(10n ** 18n) } } }, token, bought),
  ]);
  const s = sellRes?.[prep.length + 2];
  if (s) {
    if (s.status !== "0x1") {
      out.sell = { ok: false, taxPct: null, reason: decodeRevert(s.error?.data ?? s.returnData, s.error?.message) };
      add("HONEYPOT", "deny", `Buying on the curve works but selling back reverts (${out.sell.reason}). This is a honeypot.`);
    } else {
      const toCurve = parseLogs(s.logs ?? []).transfers.filter((t) => t.asset.toLowerCase() === token.toLowerCase() && t.to.toLowerCase() === curve.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
      out.sell = { ok: true, taxPct: pct(bought, toCurve) };
      taxFinding(add, "SELL", out.sell.taxPct);
    }
  }
  const t = transferRes?.[prep.length + 1];
  if (t) {
    if (t.status !== "0x1") {
      out.transfer = { ok: false, taxPct: null, reason: decodeRevert(t.error?.data ?? t.returnData, t.error?.message) };
      add("TRANSFER_BLOCKED", "deny", `Tokens cannot be sent to another wallet after buying (${out.transfer.reason}).`);
    } else {
      const got = parseLogs(t.logs ?? []).transfers.filter((x) => x.asset.toLowerCase() === token.toLowerCase() && x.to.toLowerCase() === STRANGER.toLowerCase()).reduce((a, x) => a + x.amount, 0n);
      out.transfer = { ok: true, taxPct: pct(bought, got) };
      taxFinding(add, "TRANSFER", out.transfer.taxPct);
    }
  }
  out.pullableBy = deep.pulledBy.map((a) => (a.toLowerCase() === STRANGER.toLowerCase() ? "anyone" : "owner"));
  if (out.pullableBy.length) add("ALLOWANCE_BYPASS", "deny", `${out.pullableBy.includes("anyone") ? "Anyone" : "The owner"} can take the tokens out of a holder's wallet without an approval: what you buy can be clawed back.`);
  return out;
}

/** Calls that give the simulated buyer some `pair` token for ETH, and how much arrives. */
async function acquire(client: PublicClient, pair: Address): Promise<{ calls: { from: Address; to: Address; data: Hex; value?: bigint }[]; amount: bigint } | null> {
  const launch = await detectLaunch(client, pair).catch(() => null);
  let call: { from: Address; to: Address; data: Hex; value?: bigint } | null = null;
  if (launch?.simulate === "ponsV2" && launch.curve && !launch.pairToken) {
    call = { from: BUYER, to: launch.curve, data: encodeFunctionData({ abi: PONS_CURVE, functionName: "buy", args: [BUY_WEI, 0n, BUYER] }), value: BUY_WEI };
  } else {
    const pool = await findPool(client, pair);
    if (pool) call = { from: BUYER, to: dex().swapRouter02, data: encodeFunctionData({ abi: ROUTER_ABI, functionName: "exactInputSingle", args: [{ tokenIn: dex().weth, tokenOut: pair, fee: pool.fee, recipient: BUYER, amountIn: BUY_WEI, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }] }), value: BUY_WEI };
  }
  if (!call) return null;
  const [r] = await sim(client, [call]);
  if (!r || r.status !== "0x1") return null;
  const amount = parseLogs(r.logs ?? []).transfers.filter((t) => t.asset.toLowerCase() === pair.toLowerCase() && t.to.toLowerCase() === BUYER.toLowerCase()).reduce((a, t) => a + t.amount, 0n);
  return amount > 0n ? { calls: [call], amount } : null;
}

// ---- routes for the deeper tests: the same buys and sells as above, for any amount
const BIG_WEI = 10n ** 17n; // 0.1 ETH
function v3Route(token: Address, pool: { address: Address; fee: number }): Route {
  return {
    label: "Uniswap v3", sink: pool.address, bigWei: BIG_WEI,
    buy: (wei) => [{ from: DEEP_BUYER, to: dex().swapRouter02, value: wei, data: encodeFunctionData({ abi: ROUTER_ABI, functionName: "exactInputSingle", args: [{ tokenIn: dex().weth, tokenOut: token, fee: pool.fee, recipient: DEEP_BUYER, amountIn: wei, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }] }) }],
    sell: (amt) => [
      { from: DEEP_BUYER, to: token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [dex().swapRouter02, maxUint256] }) },
      { from: DEEP_BUYER, to: dex().swapRouter02, data: encodeFunctionData({ abi: ROUTER_ABI, functionName: "exactInputSingle", args: [{ tokenIn: token, tokenOut: dex().weth, fee: pool.fee, recipient: DEEP_BUYER, amountIn: amt, amountOutMinimum: 0n, sqrtPriceLimitX96: 0n }] }) },
    ],
  };
}
function v4Route(token: Address, p: V4Key): Route {
  const native = p.currency0.toLowerCase() === NATIVE.toLowerCase() || p.currency1.toLowerCase() === NATIVE.toLowerCase();
  const pairToken = native ? NATIVE : dex().weth;
  const key: V4Key = { currency0: p.currency0, currency1: p.currency1, fee: p.fee, tickSpacing: p.tickSpacing, hooks: p.hooks };
  const zfo = p.currency0.toLowerCase() === pairToken.toLowerCase();
  return {
    label: "Uniswap v4", sink: dex().poolManager, bigWei: BIG_WEI,
    buy: (wei) => [
      ...(native ? [] : [
        { from: DEEP_BUYER, to: dex().weth, data: encodeFunctionData({ abi: WETH_DEPOSIT, functionName: "deposit" }), value: wei },
        { from: DEEP_BUYER, to: dex().weth, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [PERMIT2, maxUint256] }) },
        { from: DEEP_BUYER, to: PERMIT2, data: encodeFunctionData({ abi: PERMIT2_APPROVE, functionName: "approve", args: [dex().weth, dex().universalRouter, (1n << 160n) - 1n, 281474976710655] }) },
      ]),
      { from: DEEP_BUYER, to: dex().universalRouter, data: v4SwapData(key, zfo, wei), value: native ? wei : 0n },
    ],
    sell: (amt) => [
      { from: DEEP_BUYER, to: token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [PERMIT2, maxUint256] }) },
      { from: DEEP_BUYER, to: PERMIT2, data: encodeFunctionData({ abi: PERMIT2_APPROVE, functionName: "approve", args: [token, dex().universalRouter, (1n << 160n) - 1n, 281474976710655] }) },
      { from: DEEP_BUYER, to: dex().universalRouter, data: v4SwapData(key, !zfo, amt) },
    ],
  };
}
function curveRoute(token: Address, curve: Address): Route {
  return {
    label: "Pons bonding curve", sink: curve, bigWei: 0n, // a big buy can graduate the curve mid-trade: not a fair limit test
    buy: (wei) => [{ from: DEEP_BUYER, to: curve, value: wei, data: encodeFunctionData({ abi: PONS_CURVE, functionName: "buy", args: [wei, 0n, DEEP_BUYER] }) }],
    sell: (amt) => [
      { from: DEEP_BUYER, to: token, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [curve, maxUint256] }) },
      { from: DEEP_BUYER, to: curve, data: encodeFunctionData({ abi: PONS_CURVE, functionName: "sell", args: [amt, 0n, DEEP_BUYER] }) },
    ],
  };
}

function F_push(out: TokenCheck, f: Finding[]) { out.findings.push(...f); }

function taxFinding(add: (c: string, s: Finding["severity"], m: string) => void, kind: "BUY" | "SELL" | "TRANSFER", tax: number | null) {
  if (tax === null || tax < 0.5) return;
  const what = kind === "BUY" ? "buy" : kind === "SELL" ? "sell" : "transfer";
  add(`${kind}_TAX`, tax >= 50 ? "deny" : tax >= 10 ? "warn" : "info", `${tax.toFixed(1)}% tax on every ${what}.`);
}

function finish(out: TokenCheck): TokenCheck {
  const deny = out.findings.filter((f) => f.severity === "deny").length;
  const warn = out.findings.filter((f) => f.severity === "warn").length;
  out.verdict = deny ? "DENY" : warn ? "WARN" : "ALLOW";
  out.riskScore = deny ? Math.min(100, 85 + deny * 5 + warn * 2) : Math.min(80, warn * 25);
  return out;
}
