/**
 * Heimdall on Elysium (chain 99901): the contracts that need no stock tokens or Chainlink feeds.
 *   HeimdallSignals and HeimdallPay (settled in USDC), HeimdallRiskOracle and HeimdallGuardModule (Safe module).
 * Vaults, Auto-Invest and $HEIM stay on Robinhood Chain.
 *
 *   DEPLOY_CONFIG=deploy/elysium.config.json npx hardhat run --build-profile production scripts/deploy-elysium.ts --network elysium
 *
 * Every contract is handed to the admin Safe in two steps; deployments/elysium.safe-accept-ownership.json is the batch
 * the Safe signs to accept.
 */
import { network } from "hardhat";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { decodeEventLog, encodeFunctionData, getAddress, isAddress, parseAbi, zeroAddress, type Address } from "viem";

type Config = { usdc: string; adminSafe: string; treasury: string; shieldSigner: string; riskReporter?: string; safeOwners?: string[]; safeThreshold?: number };
const cfg = JSON.parse(readFileSync(process.env.DEPLOY_CONFIG ?? "deploy/elysium.config.json", "utf8")) as Config;
const { viem, networkName } = await network.connect();
const pc = await viem.getPublicClient();
const [wallet] = await viem.getWalletClients();
const me = getAddress(wallet.account.address);
const wait = async (hash: Promise<`0x${string}`>) => {
  const r = await pc.waitForTransactionReceipt({ hash: await hash });
  if (r.status !== "success") throw new Error(`transaction ${r.transactionHash} reverted`);
};
const addr = (v: string | undefined, label: string): Address => {
  if (!v || !isAddress(v)) throw new Error(`config ${label}: not an address (${v})`);
  return getAddress(v);
};
const hasCode = async (a: Address) => ((await pc.getCode({ address: a })) ?? "0x").length > 2;

// ── preflight ──────────────────────────────────────────────
const chainId = await pc.getChainId();
if (chainId !== 99901) throw new Error(`expected Elysium (99901), got ${chainId}`);

// adminSafe "new": create the admin Safe here (SafeL2 1.4.1, the same version as on Robinhood Chain) with safeOwners/safeThreshold
const SAFE_FACTORY: Address = "0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67", SAFE_L2: Address = "0x29fcB43b46531BcA003ddC8FCB67FFE91900C762", FALLBACK: Address = "0xfd0732Dc9E303f09fCEf3a7388Ad10A83459Ec99";
if (cfg.adminSafe === "new") {
  const owners = (cfg.safeOwners ?? []).map((o, i) => addr(o, `safeOwners[${i}]`));
  const threshold = cfg.safeThreshold ?? 2;
  if (owners.length < threshold || threshold < 1) throw new Error("safeOwners / safeThreshold invalid");
  const setup = encodeFunctionData({ abi: parseAbi(["function setup(address[],uint256,address,bytes,address,address,uint256,address)"]), functionName: "setup", args: [owners, BigInt(threshold), zeroAddress, "0x", FALLBACK, zeroAddress, 0n, zeroAddress] });
  const FACTORY_ABI = parseAbi(["function createProxyWithNonce(address,bytes,uint256) returns (address)", "event ProxyCreation(address indexed proxy, address singleton)"]);
  const hash = await wallet.writeContract({ address: SAFE_FACTORY, abi: FACTORY_ABI, functionName: "createProxyWithNonce", args: [SAFE_L2, setup, BigInt(Date.now())], chain: undefined });
  const r = await pc.waitForTransactionReceipt({ hash });
  const log = r.logs.find((l) => getAddress(l.address) === SAFE_FACTORY);
  if (r.status !== "success" || !log) throw new Error("Safe creation failed");
  const proxy = (decodeEventLog({ abi: FACTORY_ABI, data: log.data, topics: log.topics }).args as { proxy: Address }).proxy;
  console.log(`admin Safe created on Elysium: ${proxy} (${threshold} of ${owners.length})`);
  cfg.adminSafe = proxy;
  if (cfg.treasury === "adminSafe") cfg.treasury = proxy;
}
const usdc = addr(cfg.usdc, "usdc"), admin = addr(cfg.adminSafe, "adminSafe"), treasury = addr(cfg.treasury, "treasury"), signer = addr(cfg.shieldSigner, "shieldSigner");
for (const [label, a] of [["usdc", usdc], ["adminSafe", admin]] as const) if (!(await hasCode(a))) throw new Error(`${label} ${a} has no code on Elysium (deploy the Safe first)`);
const sym = await pc.readContract({ address: usdc, abi: parseAbi(["function symbol() view returns (string)"]), functionName: "symbol" });
if (sym !== "USDC") throw new Error(`usdc ${usdc} has symbol ${sym}`);
const bal = await pc.getBalance({ address: me });
console.log(`network ${networkName} (${chainId}) · deployer ${me} · ${Number(bal) / 1e18} HYPE`);
if (bal === 0n) throw new Error("deployer has no HYPE for gas");

// ── deploy ─────────────────────────────────────────────────
const signals = await viem.deployContract("HeimdallSignals", [usdc, me, treasury]);
const pay = await viem.deployContract("HeimdallPay", [usdc, me, treasury]);
const riskOracle = await viem.deployContract("HeimdallRiskOracle", [me]);
const guardModule = await viem.deployContract("HeimdallGuardModule", [me, signer]);
console.log(`HeimdallSignals       ${signals.address}\nHeimdallPay           ${pay.address}\nHeimdallRiskOracle    ${riskOracle.address}\nHeimdallGuardModule   ${guardModule.address}`);

if (cfg.riskReporter && isAddress(cfg.riskReporter)) await wait(riskOracle.write.setReporter([getAddress(cfg.riskReporter), true]));

// ── hand over to the Safe (2-step) ─────────────────────────
for (const c of [signals, pay, riskOracle, guardModule]) await wait(c.write.transferOwnership([admin]));
if (!(await guardModule.read.isShieldSigner([signer]))) throw new Error("guard module: Shield signer not set");
for (const c of [signals, pay, riskOracle, guardModule]) if (getAddress(await c.read.pendingOwner()) !== admin) throw new Error("ownership transfer not pending");

// ── outputs ────────────────────────────────────────────────
const block = await pc.getBlockNumber();
const out = { network: networkName, chainId, block: block.toString(), deployer: me, adminSafe: admin, treasury, shieldSigner: signer, usdc,
  contracts: { HeimdallSignals: signals.address, HeimdallPay: pay.address, HeimdallRiskOracle: riskOracle.address, HeimdallGuardModule: guardModule.address } };
mkdirSync("deployments", { recursive: true });
writeFileSync(`deployments/${networkName}.json`, JSON.stringify(out, null, 2));
const accept = encodeFunctionData({ abi: parseAbi(["function acceptOwnership()"]), functionName: "acceptOwnership" });
writeFileSync(`deployments/${networkName}.safe-accept-ownership.json`, JSON.stringify({
  version: "1.0", chainId: String(chainId), createdAt: Date.now(),
  meta: { name: "Heimdall on Elysium: accept ownership", description: "Safe accepts ownership of HeimdallSignals, HeimdallPay, HeimdallRiskOracle and HeimdallGuardModule" },
  transactions: [signals.address, pay.address, riskOracle.address, guardModule.address].map((to) => ({ to, value: "0", data: accept })),
}, null, 2));
console.log(`\nwrote deployments/${networkName}.json\nWeb env:\nNEXT_PUBLIC_ELYSIUM_SIGNALS_ADDRESS=${signals.address}\nNEXT_PUBLIC_ELYSIUM_PAY_ADDRESS=${pay.address}\nNEXT_PUBLIC_ELYSIUM_RISK_ORACLE_ADDRESS=${riskOracle.address}\nNEXT_PUBLIC_ELYSIUM_GUARD_MODULE_ADDRESS=${guardModule.address}`);
