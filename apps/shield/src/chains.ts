import { defineChain, type Address } from "viem";

export const robinhoodMainnet = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.mainnet.chain.robinhood.com"] } },
  blockExplorers: {
    default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" },
  },
  contracts: {
    // Canonical Multicall3 (aggregate3), verified onchain 2026-11-23. 0x2cAC…DaD1 from the docs has no aggregate3.
    multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
  },
});

export const robinhoodTestnet = defineChain({
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.chain.robinhood.com"] } },
  blockExplorers: {
    default: { name: "Explorer", url: "https://explorer.testnet.chain.robinhood.com" },
  },
  testnet: true,
});

/** Elysium: Kinetiq's Arbitrum Orbit L2 on Hyperliquid (settles to HyperEVM, HYPE for gas). Live since 2026-11-09. */
export const elysiumMainnet = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

export const SUPPORTED_CHAINS = {
  [robinhoodMainnet.id]: robinhoodMainnet,
  [robinhoodTestnet.id]: robinhoodTestnet,
  [elysiumMainnet.id]: elysiumMainnet,
} as const;

/** Chain IDs the API accepts in a request body. */
export const CHAIN_IDS = [4663, 46630, 99901] as const;

export type SupportedChainId = keyof typeof SUPPORTED_CHAINS;

/** Pseudo-address used by eth_simulateV1 (traceTransfers) for native ETH movements. */
export const NATIVE_ASSET: Address = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

/** Canonical contracts published in the Robinhood Chain docs (mainnet). */
export const KNOWN_CONTRACTS: Record<number, Record<string, { name: string; kind: "token" | "protocol" }>> = {
  4663: {
    "0x0bd7d308f8e1639fab988df18a8011f41eacad73": { name: "WETH", kind: "token" },
    "0x5fc5360d0400a0fd4f2af552add042d716f1d168": { name: "USDG", kind: "token" },
    "0x000000000022d473030f116ddee9f6b43ac78ba3": { name: "Permit2", kind: "protocol" },
    "0x2cac2d899ecc914d704feaae33ac1bf36277dad1": { name: "Multicall", kind: "protocol" },
  },
  99901: {
    "0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65": { name: "USDC", kind: "token" },
    "0x3bde42a1da8f1d95564f2c4a51a0cf73a725674c": { name: "USD₮0", kind: "token" },
    "0x000000000022d473030f116ddee9f6b43ac78ba3": { name: "Permit2", kind: "protocol" },
    "0xca11bde05977b3631167028862be2a173976ca11": { name: "Multicall3", kind: "protocol" },
    "0x61ebbc3a29f1970af2ce862ba9c5364832e14d17": { name: "Elysium Gateway Router", kind: "protocol" },
    "0x5dc84e4cb0f9082246e92a5585c5395592b1af1f": { name: "Elysium ERC-20 Gateway", kind: "protocol" },
  },
  46630: {
    "0x000000000022d473030f116ddee9f6b43ac78ba3": { name: "Permit2", kind: "protocol" },
    "0xa432504b6f04cafe775b09d8aa92e8dbe41ec7a8": { name: "Multicall", kind: "protocol" },
  },
};

// Heimdall's own deployed contracts, named once their addresses are set in the environment.
for (const [envKey, name] of [["HEIMDALL_PAY_ADDRESS", "Heimdall Pay"], ["HEIMDALL_FACTORY_ADDRESS", "Heimdall Vault Factory"], ["HEIMDALL_SIGNALS_ADDRESS", "Heimdall Signals"], ["HEIMDALL_STAKING_ADDRESS", "Heimdall Staking"]] as const) {
  const a = process.env[envKey];
  if (a && /^0x[0-9a-fA-F]{40}$/.test(a)) KNOWN_CONTRACTS[4663]![a.toLowerCase()] = { name, kind: "protocol" };
}

export function knownContract(chainId: number, address?: string | null) {
  if (!address) return undefined;
  return KNOWN_CONTRACTS[chainId]?.[address.toLowerCase()];
}
