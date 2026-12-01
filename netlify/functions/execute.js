const { handleExecute } = require("../../lib/core");

// Netlify hands us the raw body as a string (or base64) — the Pabal signature
// covers those exact bytes, so we pass them through untouched.
exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: { "content-type": "application/json" }, body: JSON.stringify({ ok: false, reason: "method_not_allowed" }) };
  }
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || "", "base64")
    : Buffer.from(event.body || "", "utf8");
  const out = await handleExecute({ headers: event.headers || {}, rawBody });
  return { statusCode: out.status, headers: { "content-type": "application/json" }, body: JSON.stringify(out.json) };
};
