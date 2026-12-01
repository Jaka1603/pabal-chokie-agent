const { handleExecute } = require("../lib/core");

// Raw body required: the Pabal signature covers the exact bytes sent.
module.exports.config = { api: { bodyParser: false } };

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", c => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false, reason: "method_not_allowed" });
  const rawBody = await readRaw(req);
  const out = await handleExecute({ headers: req.headers, rawBody });
  res.status(out.status).json(out.json);
};
