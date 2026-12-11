# ⚡ VoltPass: battery passports you can check, not just read

**BlockJump Open Innovation Challenges 2026 · Challenge 2 · Digital Product Passports**

[![CI](https://github.com/BeharXhosha/voltpass/actions/workflows/ci.yml/badge.svg)](https://github.com/BeharXhosha/voltpass/actions/workflows/ci.yml) · Code: https://github.com/BeharXhosha/voltpass

From **18 February 2027** every EV battery, e-bike/e-scooter battery and industrial battery over 2 kWh placed on the
EU market needs a digital **battery passport** (Regulation (EU) 2023/1542, Art. 77). Its most valuable field, the
**State of Health**, keeps changing for 10–15 years after the battery leaves the factory, and is exactly what a used-EV
buyer cannot check today.

VoltPass covers **all three Art. 77 categories** with one passport model:

| Category | Example in the demo | Installed in | Identified by |
|---|---|---|---|
| `EV` | CellForge P77, 77 kWh car pack | a vehicle | VIN |
| `LMT` (e-bikes, e-scooters) | CellForge L05, 0.5 kWh e-bike pack | a bike or scooter frame | frame number |
| `INDUSTRIAL` (> 2 kWh) | CellForge S10, 10 kWh solar storage; also every second-life EV pack | a site | site / asset ID |

The server refuses an installation that does not fit the category (e.g. an industrial battery "installed in a vehicle").

VoltPass anchors **every version** of a battery passport as a TAR in the **Compellio Registry** and lets any buyer,
workshop, customs officer or recycler verify it **against the TAR smart contract, not against our server**.

| Step | Who | What happens | Compellio Registry API |
|---|---|---|---|
| 0 | VoltPass | Root asset schema + **Battery Passport TAR Profile**; one **Organization TAR** (public key) per actor | `POST /api/v1/TAR` |
| 1 | Manufacturer | Issues the passport; composition, dismantling and due diligence are **sealed** (only salted digests go on the TAR) | `POST /api/v1/TAR` → v1 |
| 2 | Workshops, customs | Signed State-of-Health tests, installation, import, repairs: one new version each | `PUT /api/v1/TAR/{id}` → v2…vn |
| 3 | Buyer / dealer / bank | Scans QR → every version re-hashed and compared with `getChecksum(v)` on-chain; dealer claim vs anchored SoH | `GET /TAR/{id}`, `GET /TAR/version/{id}:{n}`, `POST /TAR/find` (VIN) |
| 4 | Repurposer | New passport linked to the original (Art. 77(6)); original closed and **frozen on-chain** with `DCAPv2.replace(successor)` | `POST` + `PUT` + contract `replace()` |
| 5 | Recycler | Opens sealed sections, checks them against the anchored digests in the browser, records recovered materials | `PUT /api/v1/TAR/{id}` |

## Live on a public testnet: check it yourself, no install

The demo ran against **Etherlink Shadownet** (public EVM testnet, chain id 127823) on 11 Dec 2026: Compellio's
DCAP.Web Registry deployed one DCAPv2 contract per passport and per organisation and anchored every version.
34 transactions, all successful, all public, covering the whole lifecycle up to second life, freeze and recycling. Open any link below in a browser:

| What | TAR contract (explorer) | Versions anchored |
|---|---|---|
| EV battery passport, CellForge P77 (VP-V5WD-CAQV) | [0xa9d6…1329](https://shadownet.explorer.etherlink.com/address/0xa9d688cda9eb0d5f08375379fa1a3f68af5f1329) | 7: issued, installed, 2 SoH tests, import, SoH test, repurposed; then **frozen** with [`replace()`](https://shadownet.explorer.etherlink.com/tx/0x1fb3a8dc8e62d2a0067647721939dc84293ffcdb6aceffd3ec65005acb5e0e2a) |
| Second-life passport, Diell Home 60 home storage (VP-DVSB-Q6BX), made from the EV pack | [0x8970…bd8b](https://shadownet.explorer.etherlink.com/address/0x89709d809c34f14020c7ab1030d3a3bdd706bd8b) | 2: second life (linked to the EV passport), recycled by Rikthim |
| E-bike battery passport, CellForge L05 (VP-3Y33-DANF) | [0xeb02…27f4](https://shadownet.explorer.etherlink.com/address/0xeb02c2912226311e11e04dd3f9815c2064c327f4) | 3: issued, installed in frame, SoH test |
| Solar-storage battery passport, CellForge S10 (VP-LQ5C-DJ6L) | [0x07c3…3565](https://shadownet.explorer.etherlink.com/address/0x07c3fe4427e301fb15b065c03e67af478a553565) | 3: issued, installed at site, SoH test |
| Organisation TARs (public keys): CellForge, E-Check München, Kosovo Customs, AutoTest Prishtina, Diell Storage, Rikthim Recycling | [0x6a28…5983](https://shadownet.explorer.etherlink.com/address/0x6a28377fe7b29d524325b7b14ed2327c92ec5983), [0x2306…9c60](https://shadownet.explorer.etherlink.com/address/0x2306cf497883b5380f9ff4284b0f23f094209c60), [0x376c…a9a6](https://shadownet.explorer.etherlink.com/address/0x376c73f26d502f78891073653fcac29e537be5a9), [0x8247…0391](https://shadownet.explorer.etherlink.com/address/0x8247e8defcb4886d49089ae09827e42d9bb90391), [0xf71e…57d5](https://shadownet.explorer.etherlink.com/address/0xf71e93b4de90a0997f091a5fa28f5cc4acea57d5), [0x58a3…816c](https://shadownet.explorer.etherlink.com/address/0x58a37f504c11854e63fa347f2da63b97d6bf816c) | key registrations |
| Asset schema and Battery Passport TAR Profile | [0x1fcc…837c](https://shadownet.explorer.etherlink.com/address/0x1fccdfcf5e003f4f49459f6db889bf265974837c), [0x7a5f…33eb](https://shadownet.explorer.etherlink.com/address/0x7a5f961c452d4f9073e6e49cb56dc3fe768c33eb) | 1 each |
| Everything the Registry wallet sent | [0xC37A…2Ba0](https://shadownet.explorer.etherlink.com/address/0xC37A9dB0d94732B50084fe1530FDC60FE8552Ba0) | 34 txs |

Example: [the EV passport's first version](https://shadownet.explorer.etherlink.com/tx/0x2fcc5cd5c9679913d6270e3bdb377cd39c79094848c135dbcfca181fa5fc0cbd)
(contract deployment, 37.75 M gas, about 0.038 XTZ test tokens). Each later version is one call of about 0.84 M gas
(about 0.0014 XTZ). On the passport page and on `/ledger`, every version links to its transaction on this explorer.
All battery and organisation data is **fictional demo data**.

## Real or simplified? (what the PoC actually does)

| Part | Status |
|---|---|
| Compellio Registry (DCAP.Web, official image), TAR create/version/read/find | **Real**, self-hosted in Docker, unmodified |
| DCAPv2 smart contracts, one per passport and per organisation | **Real**, deployed on a public testnet (above) and on a local chain |
| Verification: re-hash every version, compare with `getChecksum(v)` on the contract | **Real**, done in the browser/CLI against the chain, not our server |
| Signatures of workshops and customs (EIP-191), revocation via Organization TARs | **Real** |
| Second life: new passport linked, old contract frozen with `replace()` | **Real**, also on the public testnet (above) |
| Sealed sections with salted digests and Merkle proofs | **Real** cryptography; access rules are simplified (role-based) |
| Organisations, batteries, VINs, measurements | **Fictional** demo data |
| Keys in browser `localStorage`, one-click demo sign-in | **Simplified** (pilot: passkeys or hardware keys) |
| State of Health values | **Entered** by the workshop; reading them from the BMS (OBD) is the next step |
| Hosting | Local Docker; not hosted publicly yet |

## Run it (5 minutes)

Requires Docker Desktop (on Windows use Git Bash). Nothing else.

```bash
git clone <this repo> voltpass && cd voltpass
docker compose up -d --build
```

| What | URL |
|---|---|
| VoltPass app | http://localhost:3000 |
| Compellio Registry API (Swagger) | http://localhost:6060/swagger |
| Local chain (Anvil JSON-RPC) | http://localhost:8545 |

Then, in the app:

1. **Overview → ▶ Run the demo battery.** Registers the profiles, 6 organisations (each with its own signing key) and one EV battery with 6 signed, anchored versions (≈ 20 s on the local chain).
2. You land on the **passport page**: green banner, SoH curve, signed timeline, and the version-by-version proof table. The dealer listing claims 96 %, the anchored record says 86.9 %.
3. **Console → 🧪 Tamper lab → Rewrite SoH in the Registry store.** This edits the off-chain JSON *on the Registry server itself*. Re-open the passport: it turns red. **Restore original records** turns it green again.
4. **Workshop & Customs** → *Sign in as AutoTest EV Prishtina* (demo mode offers one-click sign-in; password `voltpass-demo`) → **Create signing key for this browser** → record a State-of-Health test, optionally with the PDF report attached. The key is generated in your browser and never leaves it; only its address is published as a new version of the organisation's TAR.
5. **Recycler** → sign in as Rikthim → **Sealed sections → Open**: the section is disclosed and its digest is checked *in your browser* against the anchored one. Signed out, or as a role without access, the request is refused.
6. **Second life** → sign in as Diell → **Sign both & link passports**: new passport, the original is closed and `replace()` is called on its contract, so it is *frozen on-chain*.
7. The passport page also checks the battery against the **EU Battery Regulation**: recycled content vs. the 2031 minimums (Art. 8), carbon-footprint class (Art. 7) and, after recycling, recovery rates vs. the 2027/2031 targets (Art. 71).
8. **Overview → ＋ Add the e-bike and solar-storage example batteries** adds an LMT and an industrial passport: same Registry, same contracts, same verifier.
9. **Scan** reads a passport QR code with the phone camera (or from a photo). **Console** shows every Registry and chain call live. **API** documents the integration API.

To stop: `docker compose down` (add `-v` to wipe the chain, Registry and app data).

## Security model

* **The server never holds an organisation's key.** Every write is *prepare → sign → commit*: the server builds the event draft
  and returns the exact payload; the organisation signs it (EIP-191) in the browser or in its own system; the server accepts it only if
  the signature recovers to a key listed in the organisation's **Organization TAR** and the passport has not changed meanwhile.
* **Keys are published on the Registry.** Adding or revoking a device key anchors a new Organization TAR version (with proof of possession).
  Events signed before a revocation stay valid; later ones are rejected. Verifiers read the keys from the Organization TAR after checking *it* on-chain.
* **Roles are enforced** per event type (a customs office cannot record a SoH test) and every event is validated against the schema published in the Battery Passport profile.
* **Sign-in** (session cookie) or **API keys** (stored as hashes) only let an organisation *ask* to write; they are never enough on their own.
* **Sealed sections** are disclosed by role (Annex XIII access levels) to signed-in organisations only.
* **Evidence files** (test reports, certificates) are stored by SHA-256; the hash is inside the signed, anchored event, so a file cannot be swapped.

## Integrations: API v1 and CLI

`/api/v1` is a REST API for workshop diagnostic benches, dealer sites and recycler ERPs. OpenAPI 3 spec at
`/api/v1/openapi.json`; guide with a full code sample at `/developers`. Reads and verification are public.

```bash
# verify any passport without trusting VoltPass: only the Registry and a chain RPC are used
cd app && npx tsx cli/voltpass.ts verify XKVP0EV23A0000417 --registry http://localhost:6060/api/v1 --rpc http://localhost:8545
```

## Tests

| Suite | What | Run (from `app/`) |
|---|---|---|
| Unit | 10 tests: core verifier, signatures, revocation, tamper, schema, installation per battery category, Merkle selective disclosure; in-memory Registry and chain | `npm test` |
| End-to-end | 31 checks across the whole lifecycle against the real Registry and chain (signing, unregistered/revoked keys, role and schema refusals, stale writes, ownership transfer, SoC and cell origin anchored, health certificates incl. forged ones, selective-disclosure proofs, contract event log vs getChecksum, tamper detection, refusal to write on tampered data, sealed digests, second life, freeze, recycling, e-bike and storage passports, category/installation mismatch refused) | `npm run e2e` |
| HTTP API | 14 checks: API-key auth, prepare/sign/commit, foreign signature refused, 401/403 rules, sealed access | `BASE=http://localhost:3000 npx tsx scripts/api-smoke.ts` |
| CI | GitHub Actions runs all of the above on every push, plus the Docker image build | `.github/workflows/ci.yml` |

For the tamper checks set `REGISTRY_DATA_DIR` to the Registry's data volume.

### Run it on the public testnet yourself (Etherlink Shadownet)

Create `.env` next to `docker-compose.yml` (Git ignores it) with a **new** wallet funded from the
[Shadownet faucet](https://shadownet.faucet.etherlink.com) (0.5 XTZ is plenty: one passport or organisation costs about
0.04 XTZ to deploy, each later version about 0.0014 XTZ):

```bash
DCAP_PRIVATE_KEY=0x<your test wallet key>
DCAP_BLOCKCHAIN_URL=https://node.shadownet.etherlink.com
DCAP_BLOCKCHAIN_ID=127823
CHAIN_NAME=Etherlink Shadownet (public testnet)
EXPLORER_TX_URL=https://shadownet.explorer.etherlink.com/tx/{hash}
CHAIN_FROM_BLOCK=<the current block number, from the explorer>
```

Then run `docker compose up -d` again. Public RPC nodes return logs for at most 500 blocks per `eth_getLogs` call and
limit JSON-RPC batches, so VoltPass records the block of each anchoring write and reads events only in small windows
around those blocks (`app/src/core/chain.ts`).

## Blockchain features beyond anchoring

| Feature | What it gives | Where |
|---|---|---|
| **On-chain proof explorer** | Each passport version's anchoring transaction, block, time and gas, read from the contract's own event log; the `/ledger` page lists every anchoring transaction on the chain | passport page, `/ledger`, `GET /api/v1/passports/{id}/chain`, `GET /api/v1/ledger` |
| **Battery Health Certificate** | Portable JSON + printable page with QR for banks and buyers: the workshop's signed test plus its anchor; verified against Registry and contract, forged values rejected | `/p/{id}/certificate`, `/certificate`, `POST /api/v1/certificates/verify` |
| **Selective disclosure (Merkle proofs)** | Sealed Annex XIII sections commit to a Merkle root over salted fields; an authorised holder can prove one field (e.g. cobalt mass) without revealing the rest | sealed sections on the passport page, `GET …/sealed/{section}/proof?field=`, `POST /api/v1/proofs/verify` |
| **Frozen predecessor** | Second-life passports are linked and the old contract is frozen with `replace()`: the chain itself refuses new versions | second life flow |

Full design, diagrams, verification algorithm and threat model: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## How VoltPass uses the Compellio Registry

| Registry feature | Where | Why it matters here |
|---|---|---|
| `POST /api/v1/TAR` | `core/registry.ts` · `server/ops.ts` `prepareIssue` · `server/profiles.ts` · `server/orgs.ts` | One TAR (one DCAPv2 contract) per passport, per profile, per organisation |
| `PUT /api/v1/TAR/{id}` | `server/ops.ts` `commit` | Each lifecycle event is a new anchored version; old versions stay readable |
| `GET /api/v1/TAR/{id}` and `/version/{id}:{n}` | `core/verify.ts` | The verifier walks **all** versions, not just the latest |
| `POST /api/v1/TAR/find` | `server/resolve.ts` | Look up a passport by VIN or serial at a workshop or the border |
| TAR Profiles / `@context` | `server/profiles.ts` | Passports and organisations point to the Battery Passport profile (Annex XIII fields, access levels) |
| Organization TAR (`tar:organization_key` + `keys`) | `server/orgs.ts` | The Registry signs with one wallet; each actor's own device keys, published in its Organization TAR, prove *who* wrote each event |
| DCAPv2 `getChecksum`, `totalVersions` | `core/chain.ts`, `core/verify.ts` | Independent check: data → SHA-256(JCS) → compared with the contract over JSON-RPC |
| DCAPv2 `predecessor`/`successor`/`replace()` | `core/chain.ts` `linkSuccessor` | Battery repurposing = new passport linked to the old one; the old one is frozen on-chain |
| DCAPv2 events `Updated(version, checksum)`, `Transferred(successor)` | `core/chain.ts` `history`/`ledger` | Per-version anchoring transaction, block, time and gas (passport page, `/ledger`, `GET /passports/{id}/chain`) |
| `dataUri` (`DCAP__UriPrefix`) | `app/src/app/api/tar-data/[address]` | Anyone holding only the contract address can fetch the payload |

**Canonicalisation.** VoltPass sends every payload already in JCS form (RFC 8785). The Registry hashes the body as received,
so the anchored checksum equals `SHA-256(JCS(payload))` and any reader can recompute it. Registrations are queued one at a time,
because the Registry does not support parallel registrations.

### What the verifier checks (`app/src/core/verify.ts`)

1. For each version *n*: `SHA-256(JCS(data))` equals `getChecksum(n-1)` read from the TAR contract.
2. The version count in the Registry equals `totalVersions()` on-chain.
3. Each event's EIP-191 signature recovers to a key in the signer's **Organization TAR** that was not revoked at the time of the event (the Organization TAR is itself verified on-chain first).
4. Each event's data follows the schema published in the Battery Passport profile.
5. Each event's `prevChecksum` equals the on-chain checksum of the version it was appended to (hash chain).
6. Successor link in the payload equals `successor()` on-chain.

VoltPass also **refuses to write** a new version on top of one that no longer matches the chain.

## Project structure

```
docker-compose.yml          chain (Anvil) + Compellio Registry (ghcr.io/compellio/dcap-web) + app
.github/workflows/ci.yml    unit + e2e + API tests against the real Registry, Docker build
docs/                       concept, PoC report source, video script
app/src/core/               framework-free, runs in browser, server and CLI
  canonical.ts              JCS + SHA-256, sealed-section digests
  registry.ts               Compellio Registry API client (JCS bodies, serialised writes, retries)
  chain.ts                  DCAPv2 contract reads + replace()
  verify.ts                 independent verification
  events.ts  schema.ts      what is signed, role rules, zod schemas (published in the profile)
app/src/server/             the VoltPass node
  ops.ts                    prepare / commit (role, schema, optimistic lock, signature, anchoring)
  orgs.ts  auth.ts          organisations, device keys, API keys, sessions
  passports.ts profiles.ts  passport index, sealed sections, evidence, TAR profiles
  demo.ts                   demo seed (plays each organisation's client) + tamper lab
app/src/app/                portals, passport page, scanner, console, /api/v1 routes
app/cli/voltpass.ts         stand-alone verifier CLI
app/scripts/                e2e.ts, api-smoke.ts
app/tests/                  unit tests
```

## Honest scope: what is a PoC simplification

* **Demo mode** (`DEMO_MODE=true`, the default) offers one-click sign-in as the demo organisations with a shared password, the demo seed and the tamper lab. Set `DEMO_MODE=false` for a pilot.
* **Browser keys live in `localStorage`.** Fine for a PoC; a pilot would use passkeys/WebAuthn, a hardware key or a wallet. The protocol does not change: any EIP-191 signer works, and the API lets workshops sign in their own systems.
* **The demo seed signs for the six organisations** with simulated client keys (registered exactly like browser keys), so the scenario can run in one click.
* **Demo dates.** The demo battery's events carry their historical dates, but are anchored when the demo runs. In real use each event is anchored when it happens.
* **One Registry wallet** pays for all transactions (as the Registry is designed); `replace()` is sent with that same key, because only the contract owner may call it.
* The Registry's `sd` (selective-disclosure) endpoints are not used: in DCAP.Web they currently return the full TAR. VoltPass implements sealed sections with salted digests instead.
* **No public hosting yet.** The app runs locally with Docker; the demo passports are anchored on the public Etherlink Shadownet testnet (see above).

## Licence

MIT for VoltPass code. The Compellio Registry (DCAP.Web) and DCAPv2 contracts are © Compellio S.A. under their own licences.
