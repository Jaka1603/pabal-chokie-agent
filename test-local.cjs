// Local approval-check simulation for the Chokie Pabal agent.
// Signs requests with a THROWAWAY wallet (generated fresh, never funded, test only)
// while the server pins that wallet's address as the expected broker.
const crypto = require("crypto");
const { ethers } = require("ethers");

const BASE = process.env.TEST_BASE || "http://127.0.0.1:8377";
const fs = require("fs");
const saved = JSON.parse(fs.readFileSync("/tmp/pabal-test-wallet.json", "utf8"));
const wallet = new ethers.Wallet(saved.key);

async function signHeaders(bodyObj, signer) {
  const rawBody = JSON.stringify(bodyObj);
  const ts = Math.floor(Date.now() / 1000);
  const bodyHash = crypto.createHash("sha256").update(rawBody, "utf8").digest("hex");
  const payload = `${signer.address.toLowerCase()}\n${ts}\n${Number(bodyObj.agentId)}\n${bodyHash}`;
  const signature = await signer.signMessage(payload);
  return {
    rawBody,
    headers: {
      "content-type": "application/json",
      "x-pabal-key-id": signer.address.toLowerCase(),
      "x-pabal-timestamp": String(ts),
      "x-pabal-signature": signature,
    },
  };
}

async function post(bodyObj, signer) {
  const { rawBody, headers } = await signHeaders(bodyObj, signer);
  const res = await fetch(BASE + "/execute", { method: "POST", headers, body: rawBody });
  return { status: res.status, json: await res.json().catch(() => null) };
}

(async () => {
  console.log("TEST_BROKER=" + wallet.address);
  const out = {};

  const health = await fetch(BASE + "/health");
  out.health = { status: health.status, json: await health.json() };

  const unsigned = await fetch(BASE + "/execute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ agentId: 41, user: "0x0", request: { action: "pabal.ping", params: {} }, context: {} }),
  });
  out.unsigned = { status: unsigned.status, json: await unsigned.json() };

  out.ping = await post({ agentId: 41, user: "0x1111111111111111111111111111111111111111", request: { action: "pabal.ping", params: {} }, context: { executions: 0 } }, wallet);
  out.chat = await post({ agentId: 41, user: "0x1111111111111111111111111111111111111111", request: { action: "persona.chat", params: { message: "halo, gimana cara cek free mint yang aman?" } }, context: {} }, wallet);
  out.prices = await post({ agentId: 41, user: "0x1111111111111111111111111111111111111111", request: { action: "research.prices", params: {} }, context: {} }, wallet);

  const stranger = ethers.Wallet.createRandom();
  out.wrongSigner = await post({ agentId: 41, user: "0x1111111111111111111111111111111111111111", request: { action: "pabal.ping", params: {} }, context: {} }, stranger);

  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error("TEST FAILED", e); process.exit(1); });
