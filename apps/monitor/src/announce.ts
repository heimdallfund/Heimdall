import { createHmac, randomBytes } from "node:crypto";

/**
 * Public announcements of staker payouts, to a Telegram channel and to X. Each channel is on only when its settings exist:
 *  - Telegram: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID (a channel id like -100… or @handle; the bot must be an admin there).
 *  - X: X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET (OAuth 1.0a user context of the account that posts).
 * A failure on one channel never blocks the other, and never fails the monitor pass.
 */
type Env = Record<string, string | undefined>;

export function payoutText(p: { toStakers: number; toTreasury: number; hash: string; explorer: string }) {
  const f = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return [
    `$HEIM stakers just earned ${f(p.toStakers)} USDC.`,
    "",
    `Today's Heimdall fees were split onchain on Elysium: ${f(p.toStakers)} USDC to stakers, ${f(p.toTreasury)} USDC to the treasury. It streams to stakers over the next 7 days.`,
    "",
    "No emissions. Every dollar is a fee someone paid to use Heimdall.",
    "",
    `${p.explorer}/tx/${p.hash}`,
  ].join("\n");
}

const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** OAuth 1.0a header for a JSON POST (the body is not part of the signature). */
export function oauthHeader(method: string, url: string, k: { key: string; secret: string; token: string; tokenSecret: string }, nonce = randomBytes(16).toString("hex"), ts = Math.floor(Date.now() / 1000).toString()) {
  const o: Record<string, string> = { oauth_consumer_key: k.key, oauth_nonce: nonce, oauth_signature_method: "HMAC-SHA1", oauth_timestamp: ts, oauth_token: k.token, oauth_version: "1.0" };
  const params = Object.keys(o).sort().map((x) => `${enc(x)}=${enc(o[x]!)}`).join("&");
  const base = [method.toUpperCase(), enc(url), enc(params)].join("&");
  o.oauth_signature = createHmac("sha1", `${enc(k.secret)}&${enc(k.tokenSecret)}`).update(base).digest("base64");
  return "OAuth " + Object.keys(o).sort().map((x) => `${enc(x)}="${enc(o[x]!)}"`).join(", ");
}

export async function announce(env: Env, text: string, fetcher: typeof fetch = fetch) {
  const done: string[] = [], failed: string[] = [];
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    const r = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true }),
    }).catch(() => null);
    (r?.ok ? done : failed).push("telegram");
  }
  if (env.X_API_KEY && env.X_API_SECRET && env.X_ACCESS_TOKEN && env.X_ACCESS_SECRET) {
    const url = "https://api.x.com/2/tweets";
    const r = await fetcher(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: oauthHeader("POST", url, { key: env.X_API_KEY, secret: env.X_API_SECRET, token: env.X_ACCESS_TOKEN, tokenSecret: env.X_ACCESS_SECRET }) },
      body: JSON.stringify({ text }),
    }).catch(() => null);
    (r?.ok ? done : failed).push("x");
  }
  return { done, failed };
}
