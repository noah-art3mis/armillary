import type { IncomingMessage } from "node:http";
import { createHmac } from "node:crypto";
import ip from "ipaddr.js";

// Render terminates public traffic at its edge. Never trust proxy headers on loopback.
export function networkId(
  req: IncomingMessage,
  render: boolean,
  secret: string,
) {
  let address = req.socket.remoteAddress;
  if (render) {
    const chain = ((req.headers["x-forwarded-for"] as string | undefined) ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(ip.isValid);
    const edge = req.headers["cf-connecting-ip"] as string;
    address = chain.includes(edge) ? edge : (chain.at(-1) ?? address);
  }
  return (
    "network-" +
    createHmac("sha256", secret)
      .update("address|" + ip.process(address!).toNormalizedString())
      .digest("base64url")
  );
}

// Only this rotating identifier is persisted. In-flight locks must survive midnight.
export function dailyNetwork(network: string, day: string) {
  return (
    "daily-" + createHmac("sha256", network).update(day).digest("base64url")
  );
}
