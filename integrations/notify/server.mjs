import { createServer } from "node:http";
import { bodyLimit, createBridge, settings } from "./bridge.mjs";

process.umask(0o077);
const host = process.env.NOTIFY_HOST || "127.0.0.1";
const port = Number(process.env.NOTIFY_PORT || "3040");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid NOTIFY_PORT.");
const bridge = createBridge({
  config: settings(process.env), database: process.env.NOTIFY_DATABASE || "./receipts.sqlite",
});

const server = createServer({
  maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 10_000,
  keepAliveTimeout: 4000, connectionsCheckingInterval: 1000,
}, async (req, res) => {
  function reply(status) {
    res.writeHead(status, { "Cache-Control": "no-store", "Content-Length": 0 });
    res.end();
  }
  try {
    if (req.method === "GET" && req.url === "/health") return reply(204);
    if (req.method !== "POST") return reply(405);
    if (req.url !== "/otp" && req.url !== "/reminders") return reply(404);
    if (Number(req.headers["content-length"]) > bodyLimit) return reply(413);
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > bodyLimit) {
        res.setHeader("Connection", "close");
        return reply(413);
      }
      chunks.push(chunk);
    }
    const status = await bridge.dispatch(req.url, new Headers(req.headers), Buffer.concat(chunks));
    reply(status);
  } catch {
    if (!res.headersSent && !res.destroyed) reply(503);
  }
});
server.maxConnections = 128;
server.listen(port, host, () => console.info("Motiva notification bridge ready."));
function stop() {
  server.close(() => bridge.close());
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
