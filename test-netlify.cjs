// Direct-invoke test of the Netlify handlers (no HTTP server).
// Uses the throwaway signer from /tmp/pabal-test-wallet.json; the core pins it
// as broker via env, exactly like the local server test.
const fs = require("fs");
process.env.PABAL_BROKER_ADDRESS = JSON.parse(fs.readFileSync("/tmp/pabal-test-wallet.json", "utf8")).address;

const crypto = require("crypto");
const { ethers } = require("ethers");
const health = require("./netlify/functions/health").handler;
const execute = require("./netlify/functions/execute").handler;

const saved = JSON.parse(fs.readFileSync("/tmp/pabal-test-wallet.json", "utf8"));
const wallet = new ethers.Wallet(saved.key);

async function signedEvent(bodyObj, signer) {
  const rawBody = JSON.stringify(bodyObj);
  const ts = Math.floor(Date.now() / 1000);
  const bodyHash = crypto.createHash("sha256").update(rawBody, "utf8").digest("hex");
  const payload = `${signer.address.toLowerCase()}\n${ts}\n${Number(bodyObj.agentId)}\n${bodyHash}`;
  return {
    httpMethod: "POST",
    headers: {
      "x-pabal-key-id": signer.address.toLowerCase(),
      "x-pabal-timestamp": String(ts),
      "x-pabal-signature": await signer.signMessage(payload),
    },
    body: rawBody,
    isBase64Encoded: false,
  };
}

(async () => {
  const out = {};
  out.health = await health({});
  const body = { agentId: 41, user: "0x1111111111111111111111111111111111111111", request: { action: "pabal.ping", params: {} }, context: {} };
  out.unsigned = await execute({ httpMethod: "POST", headers: {}, body: JSON.stringify(body), isBase64Encoded: false });
  out.ping = await execute(await signedEvent(body, wallet));
  out.chat = await execute(await signedEvent({ agentId: 41, user: body.user, request: { action: "persona.chat", params: { message: "siapa kamu?" } }, context: {} }, wallet));
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error("TEST FAILED", e); process.exit(1); });
