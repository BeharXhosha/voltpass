# VoltPass — battery passports you can check, not just read

**Challenge 2 · Digital Product Passports · BlockJump Open Innovation Challenges 2026**

## 1. The problem in one sentence

From **18 February 2027** every EV battery, light-means-of-transport battery (e-bike, e-scooter) and
industrial battery above 2 kWh placed on the EU market must carry a **digital battery passport**
(Regulation (EU) 2023/1542, Art. 77), but a passport is only useful if the buyer, the workshop and
the recycler can **prove that nobody quietly changed it**, and the most valuable field
(**State of Health**) keeps changing for 10–15 years after the battery leaves the factory.

## 2. Why Kosovo, why now

* **1,880,370 new battery-electric cars** were registered in the EU in 2025 (17.4 % of new cars, +29.9 % on 2024, ACEA).
  Within a few years they reach the used market, in the EU and in neighbouring markets such as Kosovo, which already
  has a well-known trust problem: rolled-back odometers.
* For an EV the battery is the odometer. It is 30–40 % of the car's value, and today a buyer in
  Prishtina has no way to know whether "battery 96 %" in a listing is true.
* The national Energy Strategy 2022–2031 targets **15,000 EVs by 2031**, and the country is adding
  rooftop solar fast, which creates a local market for **second-life batteries** (old EV packs reused as home storage).
* As an EU candidate, Kosovo will take over the EU battery rules. Kosovo workshops,
  dealers and recyclers that can read and update EU passports gain an advantage before then.

## 3. The idea

VoltPass is a battery passport whose **every version is anchored as a TAR** in the Compellio
Registry. It follows one battery through its whole life, and every reader verifies it
**against the blockchain, not against our server**.

| Life stage | Who | What VoltPass does | Registry API |
|---|---|---|---|
| 0. Setup | VoltPass | Publishes the **Battery Passport TAR Profile** (JSON-LD, Annex XIII fields) that every passport points to in `@context` | `POST /TAR` (profile) |
| 1. Manufacture | Cell/pack maker | Issues the passport: chemistry, capacity, carbon footprint, recycled content, plus **sealed restricted sections** | `POST /TAR` → v1 |
| 2. Use & service | Certified diagnostic workshop (DE or Kosovo) | Records a signed **State-of-Health test** | `PUT /TAR/{id}` → v2, v3… |
| 3. Border | Kosovo Customs / importer | Records import, links VIN | `PUT` + `POST /TAR/find` by VIN |
| 4. Purchase | Buyer, dealer, bank, insurer | Scans QR. VoltPass re-hashes **every version** (JCS + SHA-256) and compares it with the checksum **read directly from the TAR smart contract**. Flags dealer claims that contradict the record | `GET /TAR/{id}`, `GET /TAR/version/{id}:n`, chain `getChecksum(n)` |
| 5. Second life | Repurposer (solar storage installer) | Creates a **new passport linked to the original** (Art. 77(6)) and freezes the original on-chain with `DCAPv2.replace(successor)` | `POST` (new TAR with `predecessor`), `PUT` (final "repurposed" version), contract `replace()` |
| 6. End of life | Recycler | Unlocks the sealed composition section with a disclosed salt, verifies it against the anchored digest, logs recovered materials | `PUT` → final version |

### Three things that make it more than "a QR code with data"

1. **Trust nobody, check the chain.** The verifier never takes the Registry's word for it. It recomputes
   `SHA-256(JCS(payload))` for each version and calls `getChecksum(version)` on the TAR contract over
   JSON-RPC. In the demo we **edit the off-chain JSON on the Registry server itself**, and every reader
   sees the passport turn red within a second.
2. **A passport that keeps living.** Each State-of-Health test, import and repair is a new TAR version.
   The buyer sees a degradation curve whose every point is anchored. A dealer who claims "96 %" when the
   last anchored test says 84 % is caught automatically.
3. **Access levels without a second database.** The regulation separates public data from data for
   "persons with a legitimate interest" (repairers, recyclers) and authorities. VoltPass anchors only a **salted digest** of each restricted
   section. The full section is shared with the right party, who checks it against the anchored digest.
   The public sees only that the sealed section exists and has not changed.

## 4. Demo storyline (2 minutes)

1. 0:00 — Hook: a used Model-X-like EV listing in Prishtina claims "Battery 96 %".
2. 0:10 — Manufacturer issues passport, TAR id appears, API log shows `POST /api/v1/TAR 201`.
3. 0:30 — Workshop in Munich records SoH 91 %, then Kosovo import, then a workshop in Prishtina records 84 %. Versions v2…v4.
4. 0:50 — Buyer scans QR: all versions ✔ verified on-chain, curve, **"Dealer claim 96 % ≠ anchored 84 %"**.
5. 1:10 — Attack: someone edits the off-chain record on the Registry server to 96 %. Re-scan, **red: checksum mismatch at v4**.
6. 1:30 — Second life: solar installer creates a new passport linked to the original; the original is frozen on-chain.
7. 1:45 — Recycler unlocks the sealed composition, it verifies, logs Li/Ni/Co recovery. Close on the business model.

## 5. Architecture

```
 Next.js app (VoltPass)                 Compellio Registry API (DCAP.Web)     Local chain (Anvil) / Etherlink testnet
 ├─ role portals (UI)       JSON(JCS) →  POST/PUT/GET/find /api/v1/TAR   →     DCAPv2 contract per passport
 ├─ lib/registry.ts  ───────────────────────────────────────────────────────→  getChecksum / totalVersions /
 ├─ lib/chain.ts  (ethers, read-only + replace)                                 predecessor / successor / replace
 ├─ lib/passport.ts (JCS, digests, sealed sections)
 └─ SQLite: org keys, sealed-section salts, dealer listings, API call log
```

* Payloads are sent **already JCS-canonicalised**, so the Registry's checksum equals `SHA-256(JCS(payload))`.
* Registrations are queued one at a time (the Registry does not support parallel registrations).
* The Registry and the chain run with one `docker compose up`. Switching to Etherlink Shadownet means changing 3 env values.

## 6. Market and adoption (summary)

* **Who pays first:** used-EV importers and dealers (per-vehicle verified battery certificate, ~€20–30),
  diagnostic workshops (SaaS seat, they resell the test), leasing companies and banks (battery value for used-EV loans).
* **Later:** battery makers and importers who need an Art. 77-compliant passport provider for the EU from 2027,
  repurposers and recyclers (access fees for sealed data).
* **Today's alternative:** a paper or PDF battery report from a workshop (unverifiable), or nothing.
* **Pilot:** 2 dealers + 1 diagnostic workshop in Prishtina + 1 solar installer, 50 vehicles, 3 months.
