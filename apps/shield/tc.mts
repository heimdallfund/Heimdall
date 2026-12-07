import { tokenCheck } from "./src/tokencheck.js";
import { withDex } from "./src/dex.js";
import { clientFor } from "./src/server.js";
for (const t of process.argv.slice(2)) {
  const t0 = Date.now();
  const r = await withDex(99901, () => tokenCheck(clientFor(99901 as any), t as any, Date.now()));
  console.log(t, r.symbol, r.verdict, r.pool?.version, r.pool?.pair, "buy", JSON.stringify(r.buy), "sell", JSON.stringify(r.sell), (Date.now()-t0)+"ms");
  console.log("  ", r.findings.map(f => f.code + ":" + f.severity).join(" "));
}
process.exit(0);
