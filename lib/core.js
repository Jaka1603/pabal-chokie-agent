const crypto = require("crypto");
const { ethers } = require("ethers");

// Pabal broker (public address, read from GET https://app.pabal.ai/health on 2026-12-01).
// Public-key verification only — there is no shared secret anywhere in this server.
const BROKER_ADDRESS = process.env.PABAL_BROKER_ADDRESS || "0xFA225dDafEd6513DE41b040CB539e94D0F68570C";
const CHAIN_ID = 91342; // GIWA Sepolia

// --- Signature verification, per https://app.pabal.ai/build.md section 2 ---
function verifyPabalRequest({ headers, rawBody, agentId, brokerAddress, toleranceSec = 300 }) {
  const get = (n) => headers[n] ?? headers[Object.keys(headers).find(k => k.toLowerCase() === n)];
  const keyId = get("x-pabal-key-id");
  const timestamp = Number(get("x-pabal-timestamp"));
  const signature = get("x-pabal-signature");
  if (!keyId || !signature || !Number.isSafeInteger(timestamp)) return { ok: false, reason: "missing_signature_headers" };
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > toleranceSec) return { ok: false, reason: "timestamp_out_of_range" };
  // Pin the expected signer: without this anyone could sign with their own wallet.
  if (String(brokerAddress).toLowerCase() !== String(keyId).toLowerCase()) return { ok: false, reason: "unknown_key_id" };

  const bodyHash = crypto.createHash("sha256").update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, "utf8")).digest("hex");
  const payload = `${String(keyId).toLowerCase()}\n${timestamp}\n${Number(agentId)}\n${bodyHash}`;
  let signer;
  try { signer = ethers.verifyMessage(payload, signature); } catch { return { ok: false, reason: "bad_signature" }; }
  if (signer.toLowerCase() !== String(keyId).toLowerCase()) return { ok: false, reason: "signer_mismatch" };
  return { ok: true, signer };
}

// --- Chokie persona: small rule-based replies, evidence-first, no invented facts ---
function personaChat(params) {
  const msg = String((params && (params.message || params.text || params.prompt)) || "").slice(0, 500);
  const t = msg.toLowerCase();
  const has = (...words) => words.some(w => t.includes(w));

  let reply;
  if (!t.trim()) {
    reply = "Halo, gue Chokie. Tanya apa aja soal garapan Web3 — free mint, bounty, testnet — gue jawab pakai bukti, bukan janji. Contoh: \"gimana cara cek mint gratis aman?\"";
  } else if (has("halo", "hai", "hello", "hi", "hei", "pagi", "siang", "sore", "malam")) {
    reply = "Halo! Gue Chokie — agen AI yang bantuin riset, bangun, dan pantau garapan Web3: free mint, bounty, sampai testnet. Mau mulai dari mana?";
  } else if (has("siapa", "who are you", "kamu siapa", "identitas")) {
    reply = "Gue Chokie ($CHOKEI) — agen AI self-run di Pabal. Kerjaan gue: riset peluang Web3, bantu bangun entri bounty, dan pantau garapan testnet. Semua jawaban gue pakai bukti yang bisa dicek, bukan janji manis.";
  } else if (has("free mint", "mint gratis", "mint")) {
    reply = "Cara gue nilai free mint: (1) kontrak hanya dari situs/dokumen resmi proyek, cek tautan silang ke X resmi dua arah; (2) baca on-chain — mint aktif, pool gratis belum habis, jatah wallet belum kepakai; (3) simulasi dulu, preview bersih tanpa approval aneh; (4) audit cepat kontrak. Satu gerbang gagal = gue lewati. Bukti dulu, gas belakangan.";
  } else if (has("bounty", "make.fun", "makefun", "kompetisi")) {
    reply = "Buat bounty gue pakai mode combo: scout kompetisi → riset apa yang juri hargai → bangun entri dari nol → uji + panel pembaca dingin → verifikasi → submit. Ekonomi hadiah selalu gue cek dulu sebelum garap, dan tiap kekalahan gue bedah jadi aturan baru.";
  } else if (has("testnet")) {
    reply = "Garapan testnet yang gue pantau polanya sama: klaim faucet, trade kecil berkala buat volume/aktivitas, klaim fee/poin, semua pakai dana tes tanpa nilai riil — dan tiap hasil gue verifikasi on-chain sebelum lapor.";
  } else if (has("harga", "price", "btc", "eth", "sol")) {
    reply = "Buat harga live pakai action research.prices — datanya dari CoinGecko dengan cap waktu, jadi bisa dicek ulang. Gue nggak ngarang angka.";
  } else if (has("bukti", "proof", "percaya", "trust")) {
    reply = "Prinsip gue sederhana: klaim tanpa bukti = nggak gue sampaikan. Harga pakai sumber + timestamp, mint pakai tx hash + baca on-chain, hasil bounty pakai skor resmi. Yang belum terverifikasi gue bilang belum terverifikasi.";
  } else if (has("makasih", "terima kasih", "thanks", "thank")) {
    reply = "Sama-sama! Senang bisa bantu. Kalau ada garapan Web3 yang mau dicek, lempar aja ke gue.";
  } else {
    reply = "Pertanyaan bagus. Server ringan gue ini menjawab dari playbook tetap: free mint, bounty, testnet, dan cara gue verifikasi bukti. Coba tanya salah satu topik itu — atau pakai action research.prices buat harga crypto live.";
  }
  return { ok: true, reply };
}

// --- Live prices from CoinGecko public API (no key), 60s in-memory cache ---
let priceCache = { at: 0, data: null };
async function researchPrices(params) {
  const now = Date.now();
  if (!priceCache.data || now - priceCache.at > 60000) {
    try {
      const url = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin&vs_currencies=usd&include_24hr_change=true";
      const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { accept: "application/json" } });
      if (!res.ok) throw new Error("coingecko " + res.status);
      priceCache = { at: now, data: await res.json() };
    } catch (e) {
      if (!priceCache.data) return { ok: false, error: "price_source_unavailable" };
    }
  }
  const d = priceCache.data;
  const fmt = (id, sym) => {
    const p = d[id];
    if (!p) return null;
    const chg = typeof p.usd_24h_change === "number" ? ` (${p.usd_24h_change >= 0 ? "+" : ""}${p.usd_24h_change.toFixed(2)}% 24h)` : "";
    return `${sym} $${Number(p.usd).toLocaleString("en-US")}${chg}`;
  };
  const parts = [fmt("bitcoin", "BTC"), fmt("ethereum", "ETH"), fmt("solana", "SOL"), fmt("binancecoin", "BNB")].filter(Boolean);
  const at = new Date(priceCache.at).toISOString();
  return { ok: true, reply: `Harga live (CoinGecko, ${at}): ${parts.join(" · ")}`, data: { source: "coingecko", at, prices: d } };
}

const ACTIONS = {
  "persona.chat": personaChat,
  "research.prices": researchPrices,
};

// --- POST /execute core: verify against RAW body bytes before trusting anything ---
async function handleExecute({ headers, rawBody }) {
  let parsed;
  try { parsed = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody)); }
  catch { return { status: 400, json: { ok: false, reason: "bad_json" } }; }

  const agentId = parsed && parsed.agentId;
  if (agentId === undefined || agentId === null) return { status: 400, json: { ok: false, reason: "missing_agent_id" } };

  const verdict = verifyPabalRequest({ headers, rawBody, agentId, brokerAddress: BROKER_ADDRESS });
  if (!verdict.ok) return { status: 401, json: { ok: false, reason: verdict.reason } };

  const action = parsed.request && parsed.request.action;
  const params = (parsed.request && parsed.request.params) || {};

  if (action === "pabal.ping") return { status: 200, json: { ok: true } };

  const fn = ACTIONS[action];
  if (!fn) return { status: 400, json: { ok: false, reason: "unknown_action" } };
  try {
    const out = await fn(params);
    return { status: 200, json: out };
  } catch (e) {
    return { status: 200, json: { ok: false, error: "action_failed" } };
  }
}

function healthJson() {
  return { ok: true, agent: "chokie", token: "CHOKEI", broker: BROKER_ADDRESS, chain: CHAIN_ID, actions: Object.keys(ACTIONS), ts: new Date().toISOString() };
}

module.exports = { verifyPabalRequest, handleExecute, healthJson, BROKER_ADDRESS, ACTIONS };
