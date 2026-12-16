import express from "express";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { WebSocketServer } from "ws";
const api = spawn(
  ".venv/bin/python",
  ["-m", "uvicorn", "backend:app", "--port", "8765", "--no-access-log"],
  { stdio: "inherit" },
);
api.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGTERM", "SIGINT", "exit"])
  process.on(signal, () => api.kill());
const app = express();
let authAttempts = 0;
setInterval(() => (authAttempts = 0), 60000).unref();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "Permissions-Policy": "camera=(self), microphone=()",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  if (!req.path.startsWith("/api/")) return next();
  if (req.method !== "GET" && req.headers["x-campus"] !== "1")
    return res.sendStatus(403);
  if (req.path.startsWith("/api/auth/") && ++authAttempts > 60)
    return res
      .status(429)
      .json({ detail: "Too many attempts. Retry in one minute." });
  if (
    req.headers["transfer-encoding"] ||
    Number(req.headers["content-length"]) > 65536
  )
    return res.sendStatus(413);
  const upstream = request(
    {
      host: "127.0.0.1",
      port: 8765,
      path: req.originalUrl,
      method: req.method,
      headers: {
        "content-type": req.headers["content-type"] || "application/json",
        cookie: req.headers.cookie || "",
      },
    },
    (r) => {
      res.writeHead(r.statusCode, {
        ...r.headers,
        "cache-control": "no-store",
      });
      r.pipe(res);
    },
  );
  upstream.on("error", () => res.sendStatus(503));
  req.pipe(upstream);
});
app.use(express.static("dist"));
const server = app.listen(3000, "0.0.0.0");
const ws = new WebSocketServer({ server, path: "/updates", maxPayload: 128 });
ws.on("connection", (socket, req) => {
  if (
    !req.headers.origin ||
    new URL(req.headers.origin).host !== req.headers.host
  )
    return socket.close();
  // Send only a refresh signal. Data always goes through authenticated endpoints.
  const timer = setInterval(() => socket.send("refresh"), 10000);
  socket.on("close", () => clearInterval(timer));
});
