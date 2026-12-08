"use client";
/**
 * Sign a Heimdall admin Safe transaction right here, without the Safe app (it does not list Elysium).
 * Owner 1 approves the transaction hash onchain (approveHash). The next owner executes it: their own wallet counts as
 * the second signature (msg.sender is an owner), so a 2-of-3 Safe needs two wallet transactions and nothing off-chain.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPublicClient, encodeFunctionData, encodePacked, getAddress, http, parseAbi, size, zeroAddress, type Address, type Hex } from "viem";
import { useAccount, useDisconnect, useSwitchChain, useWriteContract } from "wagmi";
import { ConnectButton } from "@/components/ConnectButton";
import { BrandLogo } from "@/components/BrandLogo";
import { ELYSIUM_ADDRESSES, elysium, explorerAddress, explorerTx, short } from "@/lib/config";

const SAFE = parseAbi([
  "function nonce() view returns (uint256)",
  "function getThreshold() view returns (uint256)",
  "function getOwners() view returns (address[])",
  "function approvedHashes(address,bytes32) view returns (uint256)",
  "function getTransactionHash(address,uint256,bytes,uint8,uint256,uint256,uint256,address,address,uint256) view returns (bytes32)",
  "function approveHash(bytes32)",
  "function execTransaction(address,uint256,bytes,uint8,uint256,uint256,uint256,address,address,bytes) payable returns (bool)",
]);
const OWNABLE = parseAbi(["function owner() view returns (address)", "function pendingOwner() view returns (address)", "function acceptOwnership()"]);
const MULTISEND_CALL_ONLY: Address = "0x9641d764fc13c8B624c04430C7356C1C7C8102e2"; // Safe 1.4.1, verified on Elysium

type Call = { to: Address; data: Hex; label: string };
type Batch = { id: string; title: string; detail: string; safe: Address; calls: Call[]; done: (c: ReturnType<typeof createPublicClient>) => Promise<boolean> };

const accept = encodeFunctionData({ abi: OWNABLE, functionName: "acceptOwnership" });
const E = ELYSIUM_ADDRESSES;
const BATCHES: Batch[] = [{
  id: "elysium-accept",
  title: "Accept ownership of the Elysium contracts",
  detail: "The deployer handed Signals, Pay, Risk Oracle and Guard Module to this Safe. Until the Safe accepts, nobody can change their settings.",
  safe: E.adminSafe,
  calls: [
    { to: E.signals, data: accept, label: "HeimdallSignals" },
    { to: E.pay, data: accept, label: "HeimdallPay" },
    { to: E.riskOracle, data: accept, label: "HeimdallRiskOracle" },
    { to: E.guardModule, data: accept, label: "HeimdallGuardModule" },
  ],
  done: async (c) => {
    const owners = await Promise.all([E.signals, E.pay, E.riskOracle, E.guardModule].map((a) => c.readContract({ address: a, abi: OWNABLE, functionName: "owner" })));
    return owners.every((o) => getAddress(o) === getAddress(E.adminSafe));
  },
}, {
  id: "elysium-route-fees",
  title: "Route Elysium fees to $HEIM stakers",
  detail: "The Safe takes the fee splitter, Signals and Pay send their fees to it (half to stakers in USDC, half to the treasury), and Signals gives $HEIM holders the 95/5 split.",
  safe: E.adminSafe,
  calls: [
    { to: "0x07d6aa3410c275fc3599614a40ba987d00013d31", data: "0x79ba5097", label: "HeimdallFeeSplitter.acceptOwnership()" },
    { to: "0x7395de45929d70e1b09b1b1ecddf8d6d7269fc0a", data: "0xf0f4426000000000000000000000000007d6aa3410c275fc3599614a40ba987d00013d31", label: "HeimdallSignals.setTreasury(fee splitter)" },
    { to: "0xbaac8f4d4a5e0b6978540fd7febd506052b6819a", data: "0x30f738be000000000000000000000000000000000000000000000000000000000000006400000000000000000000000007d6aa3410c275fc3599614a40ba987d00013d31", label: "HeimdallPay.setFee(1%, fee splitter)" },
    { to: "0x7395de45929d70e1b09b1b1ecddf8d6d7269fc0a", data: "0xc3d1af58000000000000000000000000d37ab75abe2484936d278f6a588bafef2b8baf200000000000000000000000000000000000000000000422ca8b0a00a42500000000000000000000000000000000000000000000000000000000000000000001f4", label: "HeimdallSignals.setHolderTerms($HEIM 5,000,000, 95/5)" }
  ] as Call[],
  done: async (c) => {
    const owner = await c.readContract({ address: E.splitter!, abi: OWNABLE, functionName: "owner" });
    return getAddress(owner) === getAddress(E.adminSafe);
  },
}];

/** One call goes straight to its target; several go through MultiSendCallOnly (delegatecall). */
function toSafeTx(calls: Call[]): { to: Address; data: Hex; operation: 0 | 1 } {
  if (calls.length === 1) return { to: calls[0]!.to, data: calls[0]!.data, operation: 0 };
  const packed = calls.map((c) => encodePacked(["uint8", "address", "uint256", "uint256", "bytes"], [0, c.to, 0n, BigInt(size(c.data)), c.data]));
  const data = encodeFunctionData({ abi: parseAbi(["function multiSend(bytes)"]), functionName: "multiSend", args: [`0x${packed.map((p) => p.slice(2)).join("")}`] });
  return { to: MULTISEND_CALL_ONLY, data, operation: 1 };
}

/** Pre-validated signature (v = 1) for an owner who approved onchain or who sends the execution. */
const approvedSig = (owner: Address) => `000000000000000000000000${owner.slice(2).toLowerCase()}${"0".repeat(64)}01`;

export function SafeSigner() {
  const client = useMemo(() => createPublicClient({ chain: elysium, transport: http() }), []);
  const { address, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { disconnect } = useDisconnect();
  const w = useWriteContract();
  const [state, setState] = useState<Record<string, { nonce: bigint; threshold: number; owners: Address[]; hash: Hex; approved: Address[]; done: boolean } | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ id: string; text: string; tx?: Hex; bad?: boolean } | null>(null);

  const load = useCallback(async () => {
    const next: typeof state = {};
    for (const b of BATCHES) {
      try {
        const [nonce, threshold, owners, done] = await Promise.all([
          client.readContract({ address: b.safe, abi: SAFE, functionName: "nonce" }),
          client.readContract({ address: b.safe, abi: SAFE, functionName: "getThreshold" }),
          client.readContract({ address: b.safe, abi: SAFE, functionName: "getOwners" }),
          b.done(client).catch(() => false),
        ]);
        const t = toSafeTx(b.calls);
        const hash = await client.readContract({ address: b.safe, abi: SAFE, functionName: "getTransactionHash", args: [t.to, 0n, t.data, t.operation, 0n, 0n, 0n, zeroAddress, zeroAddress, nonce] });
        const marks = await Promise.all(owners.map((o) => client.readContract({ address: b.safe, abi: SAFE, functionName: "approvedHashes", args: [o, hash] })));
        next[b.id] = { nonce, threshold: Number(threshold), owners: owners.map((o) => getAddress(o)), hash, approved: owners.filter((_, i) => marks[i]! > 0n).map((o) => getAddress(o)), done };
      } catch { next[b.id] = null; }
    }
    setState(next);
  }, [client]);
  useEffect(() => { load(); }, [load]);

  async function send(b: Batch, kind: "approve" | "execute") {
    const s = state[b.id];
    if (!s || !address) return;
    setBusy(`${b.id}:${kind}`); setMsg(null);
    try {
      if (chainId !== elysium.id) await switchChainAsync({ chainId: elysium.id });
      const me = getAddress(address);
      let hash: Hex;
      if (kind === "approve") {
        hash = await w.writeContractAsync({ address: b.safe, abi: SAFE, functionName: "approveHash", args: [s.hash], chainId: elysium.id });
      } else {
        const signers = [...new Set([...s.approved, me])].sort((x, y) => (BigInt(x) < BigInt(y) ? -1 : 1));
        const t = toSafeTx(b.calls);
        hash = await w.writeContractAsync({ address: b.safe, abi: SAFE, functionName: "execTransaction", chainId: elysium.id,
          args: [t.to, 0n, t.data, t.operation, 0n, 0n, 0n, zeroAddress, zeroAddress, `0x${signers.map(approvedSig).join("")}`] });
      }
      const r = await client.waitForTransactionReceipt({ hash });
      setMsg({ id: b.id, text: r.status === "success" ? (kind === "approve" ? "Approved. The next owner can execute." : "Executed.") : "The transaction reverted.", tx: hash, bad: r.status !== "success" });
      await load();
    } catch (e) {
      setMsg({ id: b.id, text: (e as { shortMessage?: string }).shortMessage ?? (e as Error).message, bad: true });
    } finally { setBusy(null); }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel p-5">
        <div className="flex items-center gap-3">
          <BrandLogo name="elysium" size={32} />
          <div>
            <div className="font-semibold">Admin Safe on Elysium</div>
            <a href={explorerAddress(E.adminSafe, elysium.id)} target="_blank" rel="noreferrer" className="font-mono text-[13px] text-muted hover:text-ink hover:underline">{E.adminSafe}</a>
          </div>
        </div>
        <ConnectButton />
      </div>

      {BATCHES.map((b) => {
        const s = state[b.id];
        const me = address ? getAddress(address) : null;
        const isOwner = !!(s && me && s.owners.includes(me));
        const iApproved = !!(s && me && s.approved.includes(me));
        const canExecute = !!(s && isOwner && new Set([...s.approved, me!]).size >= s.threshold);
        return (
          <section key={b.id} className="rounded-xl border border-line bg-panel">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-6 py-5">
              <div className="max-w-[640px]">
                <h2 className="text-[18px] font-semibold">{b.title}</h2>
                <p className="mt-1 text-[14px] text-muted">{b.detail}</p>
              </div>
              {s === undefined ? <span className="text-[13px] text-muted">Loading…</span>
                : s === null ? <span className="text-[13px] text-deny">Could not read the Safe</span>
                : s.done ? <span className="rounded-sm bg-allow-soft px-2.5 py-1 text-[13px] font-semibold text-allow">Done</span>
                : <span className="rounded-sm bg-ice px-2.5 py-1 font-mono text-[13px]">{s.approved.length} / {s.threshold} approved · nonce {s.nonce.toString()}</span>}
            </header>
            <ul className="divide-y divide-line">
              {b.calls.map((c) => (
                <li key={c.to} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-[14px]">
                  <span className="font-medium">{c.label.includes("(") ? c.label : `${c.label}.acceptOwnership()`}</span>
                  <a href={explorerAddress(c.to, elysium.id)} target="_blank" rel="noreferrer" className="font-mono text-[13px] text-muted hover:underline">{short(c.to)}</a>
                </li>
              ))}
            </ul>
            {s && !s.done && (
              <div className="flex flex-col gap-4 border-t border-line px-6 py-5">
                <div className="flex flex-wrap gap-2">
                  {s.owners.map((o) => (
                    <span key={o} className={`inline-flex items-center gap-2 rounded-sm border px-2.5 py-1 font-mono text-[12.5px] ${s.approved.includes(o) ? "border-allow/40 bg-allow-soft text-allow" : "border-line text-muted"}`}>
                      {s.approved.includes(o) ? "✓" : "·"} {short(o)}{me === o ? " (you)" : ""}
                    </span>
                  ))}
                </div>
                {me && <p className="flex flex-wrap items-center gap-3 text-[14px]"><span className="text-muted">Connected:</span><span className="font-mono">{me}</span><button type="button" onClick={() => disconnect()} className="text-[13px] font-medium text-brand underline">Disconnect</button></p>}
                {!me ? <p className="text-[14px] text-muted">Connect an owner wallet to sign.</p>
                  : !isOwner ? <p className="text-[14px] text-deny">Connected wallet <span className="font-mono">{me}</span> is not an owner of the Safe. Switch to one of the owners above in your wallet app, then disconnect and connect again.</p>
                  : (
                    <div className="flex flex-wrap gap-3">
                      {!canExecute && !iApproved && <button type="button" disabled={!!busy} onClick={() => send(b, "approve")} className="btn btn-primary min-h-11 px-5 disabled:opacity-60">{busy === `${b.id}:approve` ? "Approving…" : "Approve (signature 1)"}</button>}
                      {canExecute && <button type="button" disabled={!!busy} onClick={() => send(b, "execute")} className="btn btn-primary min-h-11 px-5 disabled:opacity-60">{busy === `${b.id}:execute` ? "Executing…" : `Execute (signature ${s.threshold})`}</button>}
                      {iApproved && !canExecute && <p className="text-[14px] text-muted">You approved. Connect another owner wallet to execute.</p>}
                    </div>
                  )}
                <p className="font-mono text-[12px] text-muted">Safe tx hash {s.hash}</p>
              </div>
            )}
            {msg?.id === b.id && (
              <p className={`border-t border-line px-6 py-4 text-[14px] ${msg.bad ? "text-deny" : "text-allow"}`}>
                {msg.text} {msg.tx && <a href={explorerTx(msg.tx, elysium.id)} target="_blank" rel="noreferrer" className="underline">View transaction</a>}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
