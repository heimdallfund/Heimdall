import { describe, expect, it } from "vitest";
import { announce, oauthHeader, payoutText } from "../src/announce.js";

describe("payout announcements", () => {
  it("writes the post without emoji", () => {
    const t = payoutText({ toStakers: 12.5, toTreasury: 12.5, hash: "0xabc", explorer: "https://elysium.kinetiq.xyz" });
    expect(t).toContain("$HEIM stakers just earned 12.50 USDC.");
    expect(t).toContain("https://elysium.kinetiq.xyz/tx/0xabc");
    expect(/\p{Extended_Pictographic}/u.test(t)).toBe(false);
  });
  it("signs X requests with OAuth 1.0a (RFC 5849 example keys)", () => {
    const h = oauthHeader("POST", "https://api.x.com/2/tweets", { key: "k", secret: "s", token: "t", tokenSecret: "ts" }, "n", "1");
    expect(h).toMatch(/^OAuth oauth_consumer_key="k", oauth_nonce="n", oauth_signature="[^"]+", oauth_signature_method="HMAC-SHA1"/);
  });
  it("posts only to configured channels and reports failures", async () => {
    const calls: string[] = [];
    const f = (async (u: string) => { calls.push(u); return new Response("{}", { status: u.includes("x.com") ? 403 : 200 }); }) as unknown as typeof fetch;
    expect(await announce({}, "hi", f)).toEqual({ done: [], failed: [] });
    const r = await announce({ TELEGRAM_BOT_TOKEN: "b", TELEGRAM_CHAT_ID: "@c", X_API_KEY: "1", X_API_SECRET: "2", X_ACCESS_TOKEN: "3", X_ACCESS_SECRET: "4" }, "hi", f);
    expect(r).toEqual({ done: ["telegram"], failed: ["x"] });
    expect(calls.length).toBe(2);
  });
});
