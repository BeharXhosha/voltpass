# VoltPass: technical architecture

This document explains how VoltPass makes a battery passport **verifiable**, not just readable. It covers the components, the data model on the Compellio Registry, the write and verification algorithms, the blockchain-level features, the threat model and the path to production. Every claim points to code and to the test that proves it.

---

## 1. Components

```mermaid
flowchart LR
  subgraph Orgs["Organisations (each holds its own keys)"]
    M[🏭 Manufacturer]:::o
    W[🔧 Workshop / bench]:::o
    C[🛃 Customs]:::o
    R[☀️ Repurposer]:::o
    Y[♻️ Recycler]:::o
  end
  subgraph VP["VoltPass app (Next.js, stateless for trust)"]
    UI[Web UI + phone QR scanner]
    API[REST API v1 · OpenAPI 3]
    OPS[prepare → commit<br/>role + schema + freshness checks]
    VER[Verifier core<br/>framework-free TypeScript]
  end
  subgraph CR["Compellio Registry (DCAP.Web)"]
    TAR[(TAR store<br/>off-chain JSON)]
    REG[/api/v1/TAR/]
  end
  subgraph CH["EVM chain (Anvil · Etherlink)"]
    K1[[DCAPv2 contract<br/>per passport]]
    K2[[DCAPv2 contract<br/>per organisation]]
  end
  Orgs -- "EIP-191 signature<br/>(browser or own system)" --> API
  UI --> OPS
  API --> OPS
  OPS -- "POST / PUT /TAR" --> REG
  REG --> TAR
  REG -- "deploy · push checksum" --> K1 & K2
  VER -- "GET /TAR/version/{id}:{n}" --> REG
  VER -- "eth_call getChecksum · eth_getLogs" --> K1 & K2
  B[👤 Buyer · bank · CLI · any third party] --> VER
  classDef o fill:#ecfdf5,stroke:#16a34a
```

**Who must be trusted for what.** VoltPass can be malicious or offline and a verifier is still safe:
- **Who wrote it:** signatures by keys published in Organization TARs.
- **Was it changed:** the contract's `getChecksum(v)`.
- **Was it recorded:** the Registry version history.

The verifier (`app/src/core/verify.ts`) uses only a Registry endpoint and a chain RPC. The same module runs in the web app, the public `/verify` API and the stand-alone CLI (`npm run verify`).

---

## 2. Data model on the Compellio Registry

| TAR | One per | Versions | Contents |
|---|---|---|---|
| **Battery Passport** | battery of any Art. 77 category: `EV`, `LMT`, `INDUSTRIAL` (and a new one per second life) | one per lifecycle event | public Annex XIII data, `stateOfHealth`, `installedIn` (vehicle by VIN, e-bike frame, or storage site), `vehicle`, `holder`, `sourcing`, sealed-section commitments (digest + Merkle root), links, and the full list of **signed events** |
| **Organization** | organisation | one per key change | name, country, role, device keys `{address, addedAt, revokedAt}` |
| **Profile** | data model | one per schema change | JSON Schemas of the passport and of each event type (published, so anyone can validate) |

The installation host must fit the category (`EV` → vehicle, `LMT` → frame, `INDUSTRIAL` → site); the server refuses a mismatch before anything is signed or anchored.

The TAR checksum is `SHA-256(JCS(payload))` (RFC 8785 canonical JSON), computed exactly as the Registry and contract do (`core/canonical.ts`; the unit test pins a value returned by the real Registry).

Each event is a signed, hash-chained record:

```json
{ "seq": 6, "type": "SOH_TEST", "at": "2026-11-21T11:00:00Z",
  "actor": { "orgTar": "urn:tar:eip155.31337:0x5FC8…", "name": "AutoTest EV Prishtina", "role": "workshop" },
  "data": { "sohPct": 86.9, "socPct": 62, "method": "OBD BMS read-out + 30-min load test",
            "evidence": [{ "name": "ATP-26-0091.pdf", "sha256": "0x…" }] },
  "prevChecksum": "0x1d7a…",      // on-chain checksum of version 5: the hash chain
  "signature": "0x…" }            // EIP-191 over JCS(event without signature)
```

---

## 3. Write path: prepare → sign → commit

The server never holds an organisation's key. Signing happens on the organisation's device: a browser key created with proof of possession, or the organisation's own system through the API.

```mermaid
sequenceDiagram
  autonumber
  participant D as Workshop device (key)
  participant V as VoltPass API
  participant R as Compellio Registry
  participant K as DCAPv2 contract
  D->>V: POST /passports/{tar}/events {type, data}
  V->>V: role may record type? data valid against profile schema?
  V->>R: GET /TAR/{tar} (latest)
  V->>K: getChecksum(latest-1): latest unchanged since anchoring?
  V-->>D: draft {seq, at, actor, data, prevChecksum} + exact bytes to sign
  D->>D: EIP-191 sign JCS(draft)
  D->>V: POST /ops/{op}/commit {signature}
  V->>V: signer ∈ keys of the org's Organization TAR (verified on-chain), not revoked
  V->>R: GET /TAR/{tar}: still the same version? (else 409, prepare again)
  V->>R: PUT /TAR/{tar} new payload (writes serialised)
  R->>K: push SHA-256(JCS(payload)) → emits Updated(version, checksum)
  V-->>D: anchored as version n
```

The server refuses to write in four cases. The e2e test checks each one:
- a stale draft (a concurrent write happened);
- a key that is unregistered or revoked;
- a role that may not record that event;
- data that fails the schema.

It also refuses to write on top of a **tampered** version (`app/scripts/e2e.ts`).

---

## 4. Verification algorithm

For a passport TAR with `n` versions (`core/verify.ts`):

1. For each version `v`: read it from the Registry (`GET /TAR/version/{id}:{v}`), recompute `SHA-256(JCS(data))`, and compare with `getChecksum(v-1)` read **from the contract**.
2. The Registry's version count must equal `totalVersions()` on-chain.
3. For each event `k`:
   - its `prevChecksum` must equal the on-chain checksum of version `k-1`, which forms a hash chain;
   - its EIP-191 signature must recover to a key listed in the signer's **Organization TAR**. That TAR is itself verified on-chain first, and the key must have been valid at the event time. Revocation is not retroactive.
   - Its data must be valid against the published profile schema.
4. The successor link in the passport must equal `successor()` on-chain. A frozen contract has `isTransferred() == true`.

Any failure turns the passport red with a reason (e.g. *"Version 6 was changed after it was anchored"*).

---

## 5. Blockchain features

### 5.1 One smart contract per passport, its own event log as an audit trail
Every TAR is a **DCAPv2 contract**. Each version emits `Updated(uint256 indexed version, string checksum)`, and freezing emits `Transferred(string successor)`.

VoltPass reads these logs directly (`core/chain.ts → history()`, `ledger()`). This gives, per version:
- the anchoring transaction, block and timestamp;
- the sending wallet and the gas used.

Where to see it:
- **Passport page → On-chain proof:** a per-version table with fingerprint now, `getChecksum`, tx, block and gas.
- **`/ledger`:** every anchoring transaction on the chain, mapped to its passport or organisation.
- **API:** `GET /api/v1/passports/{id}/chain` and `GET /api/v1/ledger`.
- **e2e:** *"contract event log: Updated events match getChecksum, plus the Transferred(successor) event"*.

**Gas measured on the local chain:**
| Operation | Gas |
|---|---|
| New passport (deploys the contract) | ≈ 1.50 M |
| Each new version | ≈ 100 k |
| `replace()` freeze | ≈ 95 k |

### 5.2 Second life: linked passports, frozen predecessor (Art. 77(6))
The repurposer signs two events. The old passport gets `REPURPOSED`; a new passport is issued with `REPURPOSED_FROM` and its predecessor link. VoltPass then calls `DCAPv2.replace(successor)` on the old contract, so the chain itself refuses any further version. The e2e test checks *"frozen original refuses further events"*.

### 5.3 Sealed sections with selective disclosure (Merkle proofs)
Annex XIII splits passport data by access level. Detailed composition, dismantling instructions and due diligence are **sealed**: the passport only commits to them.

```
digest     = SHA-256(JCS({section, salt, data}))              whole-section check for authorised readers
salt_k     = SHA-256(sectionSalt ‖ ":" ‖ key)                per-field salt (values cannot be guessed)
leaf_k     = SHA-256(0x00 ‖ JCS({section, key, value, salt_k}))
node       = SHA-256(0x01 ‖ left ‖ right)                     domain-separated, odd node carried up
merkleRoot = root over the fields, sorted by key / array index
```

An organisation allowed to open a section can export a proof for **one field**, e.g. the cobalt mass for a buyer or one dismantling step for a workshop (`GET …/sealed/{section}/proof?field=cobalt_kg`). Anyone can check it at `/certificate` or with `POST /api/v1/proofs/verify`.

The check recomputes the root from the leaf and its sibling hashes. It then compares that root with the one inside the passport, and verifies the passport on-chain. The verifier learns that one value and nothing else.

Tests:
- **Unit:** every field proves; an edited value, a relabelled field and a foreign root all fail; the proof contains no other value.
- **e2e:** proof against the real anchored passport.

### 5.4 Battery Health Certificate: portable, checkable without an account
A bank or buyer often needs one fact: *"this battery had 86.9 % SoH on 21 Nov, measured by this workshop"*. The certificate (`core/certificate.ts`) is a JSON file. It contains the workshop's **signed event verbatim** and its anchor (TAR id, version, contract, on-chain checksum), plus a printable page with a QR code.

Verification runs these checks:
1. The printed result equals the signed data.
2. The signature recovers to the named key.
3. Registry version `n` contains exactly this event.
4. `SHA-256(JCS(v_n)) == getChecksum(n-1)`.
5. The signer's key was in the workshop's Organization TAR at that time.
6. The whole passport verifies.

It also reports newer tests and the current status. The e2e test checks that a genuine certificate passes, and that both an edited printed value and an edited event plus value are rejected.

---

## 6. How the Compellio Registry API is used

| Registry call | Where | Purpose |
|---|---|---|
| `POST /api/v1/TAR` | `server/ops.ts`, `orgs.ts`, `profiles.ts` | New passport, Organization or Profile TAR: deploys its DCAPv2 contract (v1) |
| `PUT /api/v1/TAR/{id}` | `server/ops.ts` | Every lifecycle event or key change becomes a new anchored version |
| `GET /api/v1/TAR/{id}` | `core/verify.ts`, `server/ops.ts` | Latest version, freshness check before commit |
| `GET /api/v1/TAR/version/{id}:{n}` | `core/verify.ts`, `core/certificate.ts` | Every historical version is re-verified, and certificates point to one |
| `POST /api/v1/TAR/find` | `server/resolve.ts` | Resolve a VIN, serial or passport id to its TAR (QR, scanner, CLI) |
| Contract `getChecksum`, `totalVersions`, `owner` | `core/chain.ts` | Independent check of every version |
| Contract `successor`, `isTransferred`, `replace()` | `core/chain.ts` | Second-life link and freeze |
| Contract events `Updated`, `Transferred` | `core/chain.ts` | Transaction-level audit trail, ledger |

Writes are serialised (`core/registry.ts`), because the Registry does not support parallel registrations.

---

## 7. Threat model

| Threat | Defence | Proven by |
|---|---|---|
| Insider edits a SoH value in the Registry store | Recomputed checksum ≠ `getChecksum(v)` → passport red | e2e *tampered v9 detected*; tamper lab in the UI |
| New data written on top of a tampered version | Commit refuses when latest ≠ chain | e2e *writing on top of a tampered version is refused* |
| Someone signs as a workshop | Signature must recover to a key in that org's Organization TAR, verified on-chain | e2e *unregistered key rejected*; unit test |
| Stolen device key | Revocation anchors a new Organization TAR version; later signatures fail, earlier stay valid | e2e *revoked key can no longer sign* / *events before revocation still verify* |
| Wrong role records data (customs writes a SoH test) | Role matrix in the published profile, enforced on commit | e2e *customs may not record a SoH test* |
| Impossible values (SoH 140 %) | Zod schemas published as JSON Schema in the Profile TAR | e2e *fails schema validation* |
| Replay or lost update | `prevChecksum` hash chain + freshness check | e2e *stale prepared event is rejected* |
| Dealer forges a certificate PDF | Certificate checked against signed event, Registry version and contract | e2e *edited certificate is rejected* |
| Too much disclosed to a buyer | Sealed sections + per-field Merkle proofs | unit + e2e selective disclosure |
| VoltPass itself lies | Verifier needs only the Registry + any chain RPC (CLI, own code) | `npm run verify` |
| Battery reused after recycling / after second life | Closed status, and the frozen contract (`replace()`) refuses writes on-chain | e2e *frozen original refuses* / *recycled passport is closed* |

**Out of scope, stated honestly:**
- Blockchain anchoring proves **who** signed and that nothing changed afterwards. It does not prove that the measurement itself was right.
- Trust in a measurement comes from accrediting workshops: an authority would publish accredited workshop Organization TARs. A BMS read-out import (OBD) would reduce manual entry.

---

## 8. From PoC to production

| PoC | Pilot / production |
|---|---|
| Local Anvil chain | Etherlink Shadownet (3 environment values, see README), then Etherlink mainnet; `EXPLORER_TX_URL` links every transaction to the public explorer |
| Browser keys in local storage | Passkeys / WebAuthn or hardware keys at workshop benches; the protocol is unchanged |
| One contract deployment per passport (~1.5 M gas) | Same, or a Merkle-batched anchor for high-volume events (the tree code is already in `core/merkle.ts`) |
| SQLite for app-side data | PostgreSQL; nothing trust-relevant is stored there |
| Demo organisations | Accreditation of workshops by an authority, published as TARs |
| — | Identifier field for the EU DPP registry (Art. 77–78) |

## 9. Tests

| Suite | Count | What it covers |
|---|---|---|
| Unit (`npm test`) | 10 | canonical JSON + checksum vs real Registry value, sealed digests, schemas, installation per battery category, signatures and revocation, verifier on clean, tampered and foreign-key passports, Merkle selective disclosure |
| End-to-end (`npm run e2e`) | 31 | whole lifecycle against the real Registry and chain, including certificates, selective disclosure, the contract event log, and e-bike (LMT) and storage (industrial) passports |
| HTTP API (`api-smoke.ts`) | 14 | OpenAPI, auth, prepare/commit over HTTP, role refusal, sealed access levels |

All suites run in GitHub Actions on every push.
