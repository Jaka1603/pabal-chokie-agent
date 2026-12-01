// Local / generic Node host entrypoint (Vercel uses /api/* instead).
const http = require("http");
const { handleExecute, healthJson } = require("./lib/core");

const PORT = process.env.PORT || 8377;

const server = http.createServer((req, res) => {
  const send = (status, obj) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body);
  };
  let pathname;
  try { pathname = new URL(req.url, "http://localhost").pathname; } catch { pathname = req.url; }

  if (req.method === "GET" && pathname === "/health") return send(200, healthJson());
  if (req.method === "POST" && pathname === "/execute") {
    const chunks = [];
    req.on("data", c => chunks.push(c));
    req.on("end", async () => {
      const rawBody = Buffer.concat(chunks);
      const out = await handleExecute({ headers: req.headers, rawBody });
      send(out.status, out.json);
    });
    return;
  }
  send(404, { ok: false, reason: "not_found" });
});

server.listen(PORT, () => console.log(`chokie pabal agent listening on :${PORT}`));
