import { afterEach, describe, expect, it } from "vitest";
import { MemoryStore } from "../src/store.js";
import { award, setBoostHook, walletPoints } from "../src/points.js";

describe("Guardian points boost", () => {
  afterEach(() => setBoostHook(undefined));
  it("doubles awards for Guardians and marks them in the log", async () => {
    const store = new MemoryStore();
    setBoostHook(async (w) => (w === "0x000000000000000000000000000000000000beef" ? 2 : 1));
    expect(await award(store, "0x000000000000000000000000000000000000beef", "report", 200, "r1")).toBe(400);
    expect(await award(store, "0x000000000000000000000000000000000000cafe", "report", 200, "r2")).toBe(200);
    const p = await walletPoints(store, "0x000000000000000000000000000000000000beef");
    expect(p.log[0]?.guardian).toBe(true);
  });
  it("falls back to 1x when the balance read fails", async () => {
    const store = new MemoryStore();
    setBoostHook(async () => { throw new Error("rpc down"); });
    expect(await award(store, "0x000000000000000000000000000000000000beef", "report", 200, "r3")).toBe(200);
  });
});
