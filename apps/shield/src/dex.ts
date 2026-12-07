import { AsyncLocalStorage } from "node:async_hooks";
import { createPublicClient, getAddress, http, type Address, type PublicClient } from "viem";
import { TOKENS, type KnownToken } from "./registry.js";

/**
 * Where Token Check trades on each network: Uniswap v3 and v4, the wrapped native token and the tokens Heimdall knows.
 * Token Check runs inside withDex(chainId, …); code that reads dex() then uses that network's contracts.
 * Elysium addresses: Uniswap's deployments for chain 99901 and Kinetiq's contract list (WHYPE, USDC), checked onchain 2026-12-07.
 */
export interface Dex {
  chainId: number;
  /** Name of the native gas token and of its wrapped ERC-20 */
  native: "ETH" | "HYPE";
  wrapped: "WETH" | "WHYPE";
  v3Factory: Address;
  swapRouter02: Address;
  weth: Address;
  poolManager: Address;
  stateView: Address;
  universalRouter: Address;
  /** Tokens Heimdall knows by name on this network (real ones, so look-alikes can be caught) */
  tokens: Record<string, KnownToken>;
  logs: PublicClient;
}

const ROBINHOOD: Dex = {
  chainId: 4663, native: "ETH", wrapped: "WETH",
  v3Factory: getAddress("0x1f7d7550b1b028f7571e69a784071f0205fd2efa"),
  swapRouter02: getAddress("0xcaf681a66d020601342297493863e78c959e5cb2"),
  weth: getAddress("0x0bd7d308f8e1639fab988df18a8011f41eacad73"),
  poolManager: getAddress("0x8366a39cc670b4001a1121b8f6a443a643e40951"),
  stateView: getAddress("0xf3334192d15450cdd385c8b70e03f9a6bd9e673b"),
  universalRouter: getAddress("0x8876789976decbfcbbbe364623c63652db8c0904"),
  tokens: TOKENS,
  // the public RPC serves wide log queries (10M blocks each); paid RPCs on free plans often allow only a few blocks
  logs: createPublicClient({ transport: http(process.env.LOGS_RPC_URL ?? "https://rpc.mainnet.chain.robinhood.com", { timeout: 15_000 }) }),
};

export const ELYSIUM_TOKENS: Record<string, KnownToken> = {
  "0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65": { symbol: "USDC", decimals: 6, stable: true },
  "0x3bde42a1da8f1d95564f2c4a51a0cf73a725674c": { symbol: "USDT0", decimals: 6, stable: true },
  "0xba876237b0f021a6c6d852d6c26e107997cc5e81": { symbol: "WHYPE", decimals: 18 },
};

const ELYSIUM: Dex = {
  chainId: 99901, native: "HYPE", wrapped: "WHYPE",
  v3Factory: getAddress("0x1707327F626496A7b5b3872e7E4d2879Df7d7a9f"),
  swapRouter02: getAddress("0x2d01411773c8C24805306E89A41F7855C3c4Fe65"),
  weth: getAddress("0xbA876237B0F021A6c6D852d6c26E107997cC5E81"),
  poolManager: getAddress("0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1"),
  stateView: getAddress("0x27eD73aE0652fdCf71d6793412A7525f32bE9dfE"),
  universalRouter: getAddress("0xA13f7611115752DEB2B13813BDDE16A5073e4b45"),
  tokens: ELYSIUM_TOKENS,
  logs: createPublicClient({ transport: http(process.env.LOGS_RPC_URL_ELYSIUM ?? "https://rpc.elysium.kinetiq.xyz", { timeout: 15_000 }) }),
};

export const DEXES: Record<number, Dex> = { 4663: ROBINHOOD, 99901: ELYSIUM };
/** Chains Token Check supports. */
export const TOKEN_CHECK_CHAINS = [4663, 99901] as const;

const als = new AsyncLocalStorage<Dex>();
/** The network the current Token Check runs on; Robinhood Chain outside withDex. */
export const dex = (): Dex => als.getStore() ?? ROBINHOOD;
export function withDex<T>(chainId: number, fn: () => T): T {
  const d = DEXES[chainId];
  if (!d) throw new Error(`Token Check does not support chain ${chainId}`);
  return als.run(d, fn);
}
