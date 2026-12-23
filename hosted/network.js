import { createHmac } from "node:crypto";
import ip from "ipaddr.js";

// Render terminates public traffic at its edge. Never trust proxy headers on loopback.
export function networkId(
  req,
  render,
  secret,
  day = new Date().toISOString().slice(0, 10),
) {
  let address = req.socket.remoteAddress;
  if (render) {
    const chain = (req.headers["x-forwarded-for"] ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(ip.isValid);
    const edge = req.headers["cf-connecting-ip"];
    address = chain.includes(edge) ? edge : (chain.at(-1) ?? address);
  }
  return (
    "network-" +
    createHmac("sha256", secret)
      .update(day + "|" + ip.process(address).toNormalizedString())
      .digest("base64url")
  );
}
