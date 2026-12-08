import { defineChain, type Address, type Chain } from "viem";

export const robinhoodChain: Chain = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_RPC_URL ?? "https://rpc.mainnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" } },
});

export const robinhoodTestnet: Chain = defineChain({
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_RPC_URL_TESTNET ?? "https://rpc.testnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Explorer", url: "https://explorer.testnet.chain.robinhood.com" } },
  testnet: true,
});

/** Elysium: Kinetiq's Arbitrum Orbit L2 on Hyperliquid (settles to HyperEVM, HYPE for gas). Chain ID 99901. */
export const elysium: Chain = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL ?? "https://rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

/** Home chain: $HEIM, vaults, staking and the first deployment of every contract live here. */
export const chain: Chain = process.env.NEXT_PUBLIC_CHAIN === "testnet" ? robinhoodTestnet : robinhoodChain;

const addr = (v?: string) => (v && /^0x[0-9a-fA-F]{40}$/.test(v) ? (v as Address) : undefined);

export const ADDRESSES = {
  usdg: addr(process.env.NEXT_PUBLIC_USDG_ADDRESS) ?? ("0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" as Address),
  factory: addr(process.env.NEXT_PUBLIC_FACTORY_ADDRESS),
  signals: addr(process.env.NEXT_PUBLIC_SIGNALS_ADDRESS),
  heim: addr(process.env.NEXT_PUBLIC_HEIM_ADDRESS),
  /** HeimdallHolderBalance: $HEIM held + staked, used for every holder check. */
  heimHolder: addr(process.env.NEXT_PUBLIC_HEIM_HOLDER_ADDRESS),
  staking: addr(process.env.NEXT_PUBLIC_STAKING_ADDRESS),
  splitter: addr(process.env.NEXT_PUBLIC_SPLITTER_ADDRESS),
  pay: addr(process.env.NEXT_PUBLIC_PAY_ADDRESS),
  autoInvest: addr(process.env.NEXT_PUBLIC_AUTOINVEST_ADDRESS),
  riskOracle: addr(process.env.NEXT_PUBLIC_RISK_ORACLE_ADDRESS),
  guardModule: addr(process.env.NEXT_PUBLIC_GUARD_MODULE_ADDRESS),
};

/** Heimdall on Elysium, deployed 2026-12-07 at block 19,374,098 (source-verified on the Elysium explorer). */
export const ELYSIUM_ADDRESSES = {
  adminSafe: "0xE7B4A41152882a187fF86A218b38c14AEf86328c" as Address,
  usdc: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65" as Address,
  signals: addr(process.env.NEXT_PUBLIC_ELYSIUM_SIGNALS_ADDRESS) ?? ("0x7395de45929d70e1b09b1b1ecddf8d6d7269fc0a" as Address),
  pay: addr(process.env.NEXT_PUBLIC_ELYSIUM_PAY_ADDRESS) ?? ("0xbaac8f4d4a5e0b6978540fd7febd506052b6819a" as Address),
  riskOracle: addr(process.env.NEXT_PUBLIC_ELYSIUM_RISK_ORACLE_ADDRESS) ?? ("0xe46d68aab0eaa61f00fa0fd5f52f94b9dcdf7e75" as Address),
  guardModule: addr(process.env.NEXT_PUBLIC_ELYSIUM_GUARD_MODULE_ADDRESS) ?? ("0x9780c98ffc73f4cf78f651c7cf9728d29f9a15f3" as Address),
  /** $HEIM staking set on Elysium, deployed 2026-12-08 after $HEIM launched on Montra (rewards in USDC, 50% of fees) */
  staking: addr(process.env.NEXT_PUBLIC_ELYSIUM_STAKING_ADDRESS) ?? ("0xd32e87a8d45820a9ccacc979e4a99d68c682d781" as Address),
  splitter: addr(process.env.NEXT_PUBLIC_ELYSIUM_SPLITTER_ADDRESS) ?? ("0x07d6aa3410c275fc3599614a40ba987d00013d31" as Address),
  heimHolder: addr(process.env.NEXT_PUBLIC_ELYSIUM_HEIM_HOLDER_ADDRESS) ?? ("0xd37ab75abe2484936d278f6a588bafef2b8baf20" as Address),
  whype: "0xbA876237B0F021A6c6D852d6c26E107997cC5E81" as Address,
};

export type NetworkId = "robinhood" | "elysium";

/** Every network Heimdall runs on, with what each one supports today. */
export const NETWORKS: Record<NetworkId, {
  id: NetworkId; chain: Chain; label: string; logo: string;
  stable: { symbol: string; address: Address; decimals: number };
  /** Shield checks (transactions, signatures, addresses) */
  shield: true;
  /** Products that need contracts or assets only the home chain has */
  tokenCheck: boolean; vaults: boolean; heim: boolean;
}> = {
  robinhood: {
    id: "robinhood", chain, label: "Robinhood Chain", logo: "/logos/robinhood-badge.svg",
    stable: { symbol: "USDG", address: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168", decimals: 6 },
    shield: true, tokenCheck: true, vaults: true, heim: true,
  },
  elysium: {
    id: "elysium", chain: elysium, label: "Elysium", logo: "/logos/elysium.svg",
    stable: { symbol: "USDC", address: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65", decimals: 6 },
    shield: true, tokenCheck: false, vaults: false, heim: false,
  },
};
export const NETWORK_LIST = [NETWORKS.robinhood, NETWORKS.elysium];
export const networkById = (chainId: number) => NETWORK_LIST.find((n) => n.chain.id === chainId) ?? NETWORKS.robinhood;

/** Official ERC-8004 registries on Robinhood Chain (same address on every chain). */
export const ERC8004 = {
  identity: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" as Address,
  reputation: "0x8004BAa17C55a88189AE136b182e5fdA19dE9b63" as Address,
};

export const SHIELD_API_URL = process.env.SHIELD_API_URL ?? "http://127.0.0.1:8787";
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.heimdall.fund";

export const explorerAddress = (a: string, chainId?: number) => `${(chainId ? networkById(chainId).chain : chain).blockExplorers?.default.url}/address/${a}`;
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const explorerTx = (h: string, chainId?: number) => `${(chainId ? networkById(chainId).chain : chain).blockExplorers?.default.url}/tx/${h}`;

/** $HEIM balance (18 decimals) that unlocks holder benefits. Default 5,000,000 HEIM. */
export const HEIM_HOLDER_MIN = BigInt(process.env.NEXT_PUBLIC_HEIM_HOLDER_MIN ?? "5000000000000000000000000");

/**
 * Stocks vaults and Auto-Invest can hold. NVDA, TSLA and GOOGL have 24/7 Chainlink feeds; the rest are priced on
 * weekdays only (closed Saturday 00:00 to Monday 01:00 UTC). Override with NEXT_PUBLIC_INVEST_TOKENS.
 */
export const INVEST_TOKENS: { symbol: string; name: string; address: Address; weekdays?: boolean }[] = (() => {
  try { if (process.env.NEXT_PUBLIC_INVEST_TOKENS) return JSON.parse(process.env.NEXT_PUBLIC_INVEST_TOKENS); } catch { /* default */ }
  return [
    { symbol: "NVDA", name: "NVIDIA", address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC" },
    { symbol: "TSLA", name: "Tesla", address: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d" },
    { symbol: "GOOGL", name: "Alphabet", address: "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3" },
    { symbol: "AMZN", name: "Amazon", address: "0x12f190a9F9d7D37a250758b26824B97CE941bF54", weekdays: true },
    { symbol: "AAPL", name: "Apple", address: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9", weekdays: true },
    { symbol: "MSFT", name: "Microsoft", address: "0xe93237C50D904957Cf27E7B1133b510C669c2e74", weekdays: true },
    { symbol: "META", name: "Meta Platforms", address: "0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35", weekdays: true },
    { symbol: "COIN", name: "Coinbase", address: "0x6330D8C3178a418788dF01a47479c0ce7CCF450b", weekdays: true },
    { symbol: "QQQ", name: "Invesco QQQ", address: "0xD5f3879160bc7c32ebb4dC785F8a4F505888de68", weekdays: true },
    { symbol: "SPCX", name: "SpaceX", address: "0x4a0E65A3EcceC6dBe60AE065F2e7bb85Fae35eEa", weekdays: true },
    { symbol: "GME", name: "GameStop", address: "0x1b0E319c6A659F002271B69dB8A7df2F911c153E", weekdays: true },
    { symbol: "MU", name: "Micron", address: "0xfF080c8ce2E5feadaCa0Da81314Ae59D232d4afD", weekdays: true },
    { symbol: "CRCL", name: "Circle", address: "0xdF0992E440dD0be65BD8439b609d6D4366bf1CB5", weekdays: true },
    { symbol: "DELL", name: "Dell", address: "0x941AE714EC6D8130c7B75d67160Ca08f1e7d11Dd", weekdays: true },
    { symbol: "USO", name: "US Oil Fund", address: "0xa30FA36Db767ad9eD3f7a60fC79526fB4d56D344", weekdays: true },
    { symbol: "SGOV", name: "iShares 0-3M T-Bills", address: "0x92FD66527192E3e61d4DDd13322Aa222DE86F9B5", weekdays: true },
  ];
})();
