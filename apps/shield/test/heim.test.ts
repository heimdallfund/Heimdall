import { describe, expect, it } from "vitest";
import { heimToken, HEIM_DEV } from "../src/heim.js";
import { MemoryStore } from "../src/store.js";

// Montra launcher event on Elysium: topics = [sig, token, creator, poolId]
const LAUNCHED = "0x4961817ce3ab7655aeb0a1693c07f08a5b793c56901461b33bb3753758244c6f";
const word = (a: string) => `0x${a.slice(2).toLowerCase().padStart(64, "0")}`;
const COPY = "0x00000000000000000000000000000000000000c0", REAL = "0x00000000000000000000000000000000000000a1";
/** creator filter happens in the RPC (topic 2), so the fake only returns launches by the dev wallet */
const fake = (tokens: Record<string, { creator: string; symbol: string }>) => {
  const launches = Object.entries(tokens).filter(([, t]) => t.creator.toLowerCase() === HEIM_DEV.toLowerCase())
    .map(([a]) => ({ topics: [LAUNCHED, word(a), word(HEIM_DEV), word("0x00")] }));
  let reads = 0;
  const client = {
    request: async () => launches,
    readContract: async ({ address }: { address: string }) => { reads++; return tokens[address.toLowerCase()]!.symbol; },
  } as never;
  return { client, reads: () => reads };
};

describe("$HEIM auto-detection (Montra on Elysium)", () => {
  it("takes only a HEIM token launched by the dev wallet, keeps it, and prefers the env address", async () => {
    const s = new MemoryStore();
    const f = fake({ [COPY]: { creator: HEIM_DEV, symbol: "NOTHEIM" }, [REAL]: { creator: HEIM_DEV, symbol: "HEIM" } });
    expect((await heimToken(s, f.client))?.toLowerCase()).toBe(REAL);
    const before = f.reads();
    expect((await heimToken(s, f.client))?.toLowerCase()).toBe(REAL); // kept: no new chain reads
    expect(f.reads()).toBe(before);
    expect((await heimToken(new MemoryStore(), f.client, "0x00000000000000000000000000000000000000E1"))?.toLowerCase()).toBe("0x00000000000000000000000000000000000000e1");
  });
  it("finds nothing before launch, and looks again at most once a minute", async () => {
    const s = new MemoryStore();
    const f = fake({ [COPY]: { creator: "0x0000000000000000000000000000000000000bad", symbol: "HEIM" } }); // copycat creator
    expect(await heimToken(s, f.client)).toBeNull();
    const n = f.reads();
    expect(await heimToken(s, f.client)).toBeNull();
    expect(f.reads()).toBe(n);
  });
  it("skips every retired $HEIM address", async () => {
    const OLD = "0xe74c9ce171bf1f5a851f9dda762f023b97c7c868", OLD2 = "0xe93566d6ae6c60972c8f2e41f59aa14caa93471e", NEW = "0x00000000000000000000000000000000000000b2";
    const f = fake({ [OLD]: { creator: HEIM_DEV, symbol: "HEIM" }, [NEW]: { creator: HEIM_DEV, symbol: "HEIM" } });
    expect((await heimToken(new MemoryStore(), f.client))?.toLowerCase()).toBe(NEW);
    const none = fake({ [OLD]: { creator: HEIM_DEV, symbol: "HEIM" }, [OLD2]: { creator: HEIM_DEV, symbol: "HEIM" } });
    expect(await heimToken(new MemoryStore(), none.client)).toBeNull(); // nothing shown between launches
  });
});
