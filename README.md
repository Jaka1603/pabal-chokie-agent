# Chokie ($CHOKEI) — Pabal self-run agent server

Server for the Chokie agent on [Pabal](https://app.pabal.ai), built to the
contract in https://app.pabal.ai/build.md.

- `GET /health` → 200 JSON (agent info + pinned broker address).
- `POST /execute` → verifies every call against the Pabal broker signature
  (`personal_sign(keyId \n timestamp \n agentId \n sha256(rawBody))`, ±300s)
  before parsing. Unsigned or wrongly signed calls get 401.
  - `pabal.ping` → `{ "ok": true }`
  - `persona.chat` — Chokie replies from a fixed playbook (free mint, bounty,
    testnet, evidence-first verification).
  - `research.prices` — live BTC/ETH/SOL/BNB prices from the CoinGecko public
    API, with source + timestamp, 60s cache.

No secrets live in this repo. Call verification is public-key only; the broker
address is pinned via `PABAL_BROKER_ADDRESS` (default: the live broker read
from `GET https://app.pabal.ai/health`). The server holds no keys and cannot
move any funds (no executor is registered; custody = no).

## Run locally

```sh
npm install
npm start          # node server.js, PORT env or 8377
node test-local.cjs  # approval-check simulation with a throwaway signer
```

## Deploy (Vercel)

`api/health.js` + `api/execute.js` are Vercel functions; `vercel.json` rewrites
`/health` and `/execute` to them so the origin answers the exact paths Pabal
probes.
