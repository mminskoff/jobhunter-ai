/* fetch() for addresses a visitor can influence. On the hosted copy it only reaches public websites,
   never the server itself or its private network, and checks every redirect too. Plain fetch() locally. */
import dns from "node:dns/promises";
import net from "node:net";
import { hostedMode } from "./profiles/registry";

const blocked = new net.BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(ip, bits, "ipv4");

/** Only ordinary public addresses pass. For IPv6 that is 2000::/3, minus ranges that wrap an IPv4 address. */
export function isPublicIp(ip: string): boolean {
  if (net.isIPv4(ip)) return !blocked.check(ip, "ipv4");
  if (!net.isIPv6(ip)) return false;
  const low = ip.toLowerCase();
  return /^[23][0-9a-f]{3}:/.test(low) && !/^2002:/.test(low) && !/^2001:(0{0,4}:|:)/.test(low);
}

async function assertPublic(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only web links work here.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);
  if (!ips.length || !ips.every(isPublicIp)) throw new Error("That link isn't a public website.");
}

export async function publicFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  if (!hostedMode()) return fetch(input, init);
  let url = new URL(input);
  for (let hop = 0; hop < 6; hop++) {
    await assertPublic(url);
    const r = await fetch(url, { ...init, redirect: "manual" });
    const next = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (!next || init.redirect === "manual") return r;
    await r.body?.cancel();
    url = new URL(next, url);
  }
  throw new Error("That link redirects too many times.");
}
