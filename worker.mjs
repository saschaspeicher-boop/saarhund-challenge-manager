import { FAVICON_BASE64 } from "./favicon.mjs";
// Access gate for the existing static Saarhund app. Never store credentials here.
const HOST = "saarhund-challenge-manager.sascha-speicher.workers.dev";
const USER = "Saarhund";
const encoder = new TextEncoder();
const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};
function reject(status, text, extras = {}) {
  return new Response(text, {
    status,
    headers: {...privateHeaders, "Content-Type": "text/plain; charset=utf-8", ...extras}
  });
}
async function matches(header, password) {
  if (!header || header.length > 4096) return false;
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header);
  if (!match) return false;
  let received;
  try { received = Uint8Array.from(atob(match[1]), c => c.charCodeAt(0)); }
  catch { return false; }
  const expected = encoder.encode(USER + ":" + password);
  const [a,b] = await Promise.all([
    crypto.subtle.digest("SHA-256",received),
    crypto.subtle.digest("SHA-256",expected)
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i=0;i<x.length;i++) diff |= x[i]^y[i];
  return diff === 0;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Even if someone enables a preview URL, the new worker will not serve it.
    if (url.hostname !== HOST || url.protocol !== "https:" || url.port) {
      return reject(404, "Nicht verfügbar.");
    }
    const password = env.SAARHUND_PASSWORD;
    // Fail closed on missing or unsuitable secret. No public fallback.
    if (typeof password !== "string" || !/^[!-~]{20,128}$/.test(password)) {
      return reject(503, "Zugangsschutz wird eingerichtet.");
    }
    if (!await matches(request.headers.get("Authorization"), password)) {
      return reject(401, "Anmeldung erforderlich.", {
        "WWW-Authenticate": 'Basic realm="Saarhund Challenge Manager", charset="UTF-8"'
      });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return reject(405, "Methode nicht erlaubt.", {"Allow":"GET, HEAD"});
    }
    if (!env.ASSETS) return reject(503, "Webseite noch nicht verfügbar.");
    // Serve only the approved favicon through the existing authenticated gate.
    if (url.pathname === "/favicon.ico") {
      const body = request.method === "HEAD" ? null : Uint8Array.from(atob(FAVICON_BASE64), c => c.charCodeAt(0));
      return new Response(body, {
        headers: {...privateHeaders, "Content-Type": "image/x-icon", "Vary": "Authorization"}
      });
    }
    const headers = new Headers(request.headers);
    headers.delete("Authorization");
    const result = await env.ASSETS.fetch(new Request(request, {headers}));
    const output = new Response(result.body, result);
    for (const [k,v] of Object.entries(privateHeaders)) output.headers.set(k,v);
    output.headers.set("Vary", "Authorization");
    return output;
  }
};
