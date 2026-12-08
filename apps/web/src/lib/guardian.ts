import { formatUnits, parseAbi, type Address } from "viem";
import { ELYSIUM_ADDRESSES } from "./config";
import { heimClient as client } from "./heim";
import { GUARDIAN_MIN } from "./heimHolders";

const ABI = parseAbi(["function balanceOf(address) view returns (uint256)", "function stakedOf(address) view returns (uint256)"]);

/** One wallet's $HEIM on Elysium (held + staked), via the HolderBalance contract the Shield API also reads. */
export async function readGuardian(address: Address) {
  const holder = ELYSIUM_ADDRESSES.heimHolder;
  if (!holder) return null;
  const [total, staked] = await Promise.all([
    client.readContract({ address: holder, abi: ABI, functionName: "balanceOf", args: [address] }),
    client.readContract({ address: holder, abi: ABI, functionName: "stakedOf", args: [address] }).catch(() => 0n),
  ]);
  const t = Number(formatUnits(total, 18)), s = Number(formatUnits(staked, 18));
  return { total: t, staked: s, held: t - s, guardian: t >= GUARDIAN_MIN };
}
