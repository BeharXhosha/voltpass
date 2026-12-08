# ⚡ VoltPass: battery passports you can check, not just read

**BlockJump Open Innovation Challenges 2026 · Challenge 2 · Digital Product Passports**

From **18 February 2027** every EV battery, e-bike/e-scooter battery and industrial battery over 2 kWh placed on the
EU market needs a digital **battery passport** (Regulation (EU) 2023/1542, Art. 77). Its most valuable field, the
**State of Health**, keeps changing for 10–15 years after the battery leaves the factory, and is exactly what a used-EV
buyer in Kosovo cannot check today.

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

1. **Overview → ▶ Run the demo battery.** Registers the profiles, 6 organisations and one EV battery with 6 anchored versions (≈ 20 s on the local chain).
2. You land on the **passport page**: green banner, SoH curve, signed timeline, and the version-by-version proof table. The dealer listing claims 96 %, the anchored record says 86.9 %.
3. **Trust console → 🧪 Tamper lab → Rewrite SoH in the Registry store.** This edits the off-chain JSON *on the Registry server itself*. Re-open the passport: it turns red. **Restore original records** turns it green again.
4. On the passport, **Sealed sections → Reading as: Recycler → Open**: the section is disclosed and its digest is checked *in your browser* against the anchored one. As *Public*, the request is refused.
5. **4 · Second life → Repurpose.** Creates the new passport, closes the original, and calls `replace()` on its contract: the original shows *Frozen on-chain*.
6. **5 · Recycler** on the second-life passport → record recycling.
7. **Trust console** shows every Registry and chain call live.

To stop: `docker compose down` (add `-v` to wipe the chain, Registry and app data).

### Automated end-to-end check

With the stack running, from `app/`:

```bash
npm install
REGISTRY_DATA_DIR=<path to the registry-data volume, optional> npm run e2e
```

It runs the whole lifecycle against the real Registry and chain and asserts 11 properties
(clean verification, VIN lookup, tamper detection, refusal to write on a tampered version, sealed digest, successor link, freeze, recycling).

### Live testnet (Etherlink Shadownet)

Create `.env` next to `docker-compose.yml` (Git ignores it) with a **new** wallet funded from the
[Shadownet faucet](https://shadownet.faucet.etherlink.com):

```bash
DCAP_PRIVATE_KEY=0x<your test wallet key>
DCAP_BLOCKCHAIN_URL=https://node.shadownet.etherlink.com
DCAP_BLOCKCHAIN_ID=127823
```

`docker compose up -d` again. The passport page then links each TAR contract to the Etherlink explorer.

## How VoltPass uses the Compellio Registry

| Registry feature | Where | Why it matters here |
|---|---|---|
| `POST /api/v1/TAR` | `app/src/lib/registry.ts` · `passport.ts` `issuePassport` · `profiles.ts` · `orgs.ts` | One TAR (one DCAPv2 contract) per passport, per profile, per organisation |
| `PUT /api/v1/TAR/{id}` | `passport.ts` `addEvent` | Each lifecycle event is a new anchored version; old versions stay readable |
| `GET /api/v1/TAR/{id}` and `/version/{id}:{n}` | `verify.ts` | The verifier walks **all** versions, not just the latest |
| `POST /api/v1/TAR/find` | `resolve.ts` | Look up a passport by VIN or serial at a workshop or the border |
| TAR Profiles / `@context` | `profiles.ts` | Passports and organisations point to the Battery Passport profile (Annex XIII fields, access levels) |
| Organization key (`tar:organization_key`) | `orgs.ts` | The Registry signs with one wallet; each actor's own key proves *who* wrote each event |
| DCAPv2 `getChecksum`, `totalVersions` | `chain.ts`, `verify.ts` | Independent check: data → SHA-256(JCS) → compared with the contract over JSON-RPC |
| DCAPv2 `predecessor`/`successor`/`replace()` | `chain.ts` `linkSuccessor` | Battery repurposing = new passport linked to the old one; the old one is frozen on-chain |
| `dataUri` (`DCAP__UriPrefix`) | `app/src/app/api/tar-data/[address]` | Anyone holding only the contract address can fetch the payload |

**Canonicalisation.** VoltPass sends every payload already in JCS form (RFC 8785). The Registry hashes the body as received,
so the anchored checksum equals `SHA-256(JCS(payload))` and any reader can recompute it. Registrations are queued one at a time,
because the Registry does not support parallel registrations.

### What the verifier checks (`app/src/lib/verify.ts`)

1. For each version *n*: `SHA-256(JCS(data))` equals `getChecksum(n-1)` read from the TAR contract.
2. The version count in the Registry equals `totalVersions()` on-chain.
3. Each event's EIP-191 signature recovers to the public key in the signer's **Organization TAR**, which is itself verified on-chain first.
4. Each event's `prevChecksum` equals the on-chain checksum of the version it was appended to (hash chain).
5. Successor link in the payload equals `successor()` on-chain.

VoltPass also **refuses to write** a new version on top of one that no longer matches the chain.

## Project structure

```
docker-compose.yml        chain (Anvil) + Compellio Registry (ghcr.io/compellio/dcap-web) + app
docs/CONCEPT.md           problem, users, demo storyline, business model
docs/REPORT.md            source of the 4-page PoC report
docs/VIDEO_SCRIPT.md      2-minute demo video script
app/                      Next.js 15 + TypeScript
  src/lib/registry.ts     Compellio Registry API client (JCS bodies, serialised writes, call log)
  src/lib/chain.ts        DCAPv2 contract reads + replace() (ethers v6)
  src/lib/verify.ts       independent verification
  src/lib/passport.ts     passport lifecycle (issue, events, repurpose, sealed sections)
  src/lib/profiles.ts     TAR profiles
  src/lib/orgs.ts         organisation TARs and event signatures
  src/app/…               role portals, passport page, market, trust console, API routes
  scripts/e2e.ts          end-to-end lifecycle test
```

## Honest scope: what is a PoC simplification

* **No login.** Each portal acts as a fixed demo organisation; organisation private keys sit in the app's SQLite database.
  A pilot would give each workshop its own key (hardware key or wallet) and sign in the browser.
* **Sealed-section access** is granted by a self-declared reader role. A pilot would bind it to authenticated accounts.
* **Demo dates.** The demo battery's events carry their historical dates, but are anchored when the demo runs.
  In real use each event is anchored when it happens.
* **One Registry wallet** pays for all transactions (as the Registry is designed); `replace()` is sent with that same key, because only the contract owner may call it.
* The Registry's `sd` (selective-disclosure) endpoints are not used: in DCAP.Web they currently return the full TAR. VoltPass implements sealed sections with salted digests instead.

## Licence

MIT for VoltPass code. The Compellio Registry (DCAP.Web) and DCAPv2 contracts are © Compellio S.A. under their own licences.
