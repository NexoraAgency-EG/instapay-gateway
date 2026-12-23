import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

const MAX_RESPONSE_BYTES = 1000;

const blocked = new net.BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(network, prefix, "ipv4");
// Outside 2000::/3 nothing is public; these ranges inside it wrap or reach other addresses.
const publicV6 = new net.BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [network, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) {
  blocked.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  if (net.isIPv4(address)) return !blocked.check(address, "ipv4");
  return net.isIPv6(address) && publicV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

function allowsPrivateTargets(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_PRIVATE_WEBHOOKS === "true";
}

export function webhookUrlProblem(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "Webhook URL is not a valid address";
  }
  if (raw.length > 500 || url.username || url.password) return "Webhook URL is not a valid address";
  if (url.protocol !== "https:" && url.protocol !== "http:") return "Webhook URL must start with https://";
  if (allowsPrivateTargets()) return null;
  if (url.protocol !== "https:") return "Webhook URL must start with https://";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  return net.isIP(host) && !isPublicAddress(host) ? "Webhook URL must be a public address" : null;
}

/** Checks the very address that is connected to, so a changed DNS answer cannot slip by. */
const publicLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0 || !list.every((a) => isPublicAddress(a.address))) {
      return callback(new Error("Webhook URL must be a public address"), "", 0);
    }
    if (options.all) {
      (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    } else {
      callback(null, list[0].address, list[0].family);
    }
  });
};

export function postWebhook(
  raw: string,
  headers: Record<string, string>,
  body: string,
  timeoutMs = 8000
): Promise<{ status: number; body: string }> {
  const problem = webhookUrlProblem(raw);
  if (problem) return Promise.reject(new Error(problem));

  const url = new URL(raw);
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = client.request(
      url,
      {
        method: "POST",
        headers: { ...headers, "Content-Length": Buffer.byteLength(body) },
        lookup: allowsPrivateTargets() ? undefined : publicLookup,
        signal: AbortSignal.timeout(timeoutMs),
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () =>
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8").slice(0, MAX_RESPONSE_BYTES),
          });
        res.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= MAX_RESPONSE_BYTES) {
            finish();
            res.destroy();
          }
        });
        res.on("end", finish);
        res.on("error", reject);
      }
    );
    req.on("error", (err) =>
      reject(err.name === "AbortError" || err.name === "TimeoutError" ? new Error("The site did not answer in time") : err)
    );
    req.end(body);
  });
}
