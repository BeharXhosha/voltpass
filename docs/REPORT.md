# VoltPass: battery passports you can check, not just read

## 1. Scope and features

**Problem.** From 18 February 2027 every EV, e-bike/e-scooter and industrial (>2 kWh) battery placed on the EU market must carry a digital battery passport (Regulation (EU) 2023/1542, Art. 77). Its most valuable field, the **State of Health (SoH)**, changes for 10–15 years after the battery leaves the factory, and is written by many parties: workshops, importers, repurposers, recyclers. Kosovo imported 44,207 vehicles in 2025, most of them used cars from the EU. For an EV, the battery is 30–40 % of the car's value. A buyer in Prishtina has no way to check a listing that says "battery 96 %". The market already knows this trust problem from rolled-back odometers.

**What the PoC does.** VoltPass follows one battery through its whole life. Every version of its passport is a TAR in the Compellio Registry, and every reader verifies it against the TAR smart contract:

1. **Manufacturer** issues the passport: chemistry, capacity, carbon footprint, recycled content, hazardous substances, cell supplier and origin. Detailed composition, dismantling instructions and due diligence are **sealed**: only a salted digest of each is anchored.
2. **Workshops and customs** sign in and add events signed in their own browser: installation (VIN), State-of-Health tests (with state of charge, method and the test report attached), ownership transfers at handover, import into Kosovo, repairs. Each one is a new TAR version.
3. **Buyer, dealer, bank** scan the QR code. VoltPass recomputes the checksum of every version and compares it with the checksum stored in the TAR contract. It checks each event's signature against the signer's own Organization TAR, and compares the dealer's claimed SoH with the last anchored test.
4. **Repurposer** (e.g. second-life home solar storage) creates a new passport linked to the original, as Art. 77(6) requires. The original is closed and frozen on-chain.
5. **Recycler** opens the sealed sections, checks them against the anchored digests in the browser, and records the recovered materials as the final version.

**How it uses the Compellio Registry API.**

| Registry API / contract | Used for |
|---|---|
| `POST /api/v1/TAR` | Root asset schema and **Battery Passport TAR Profile** (Annex XIII fields, access levels, JSON Schemas of every event); one **Organization TAR** per actor (holds its signing keys); one TAR per passport |
| `PUT /api/v1/TAR/{id}` | Every lifecycle event = new anchored version; earlier versions stay readable. Adding or revoking an organisation's key = new Organization TAR version |
| `GET /TAR/{id}`, `GET /TAR/version/{id}:{n}` | The verifier reads **all** versions |
| `POST /TAR/find` | Find a passport by VIN or serial at a workshop or the border |
| DCAPv2 `getChecksum`, `totalVersions` | Independent check over JSON-RPC: SHA-256(JCS(payload)) must equal the checksum on-chain |
| DCAPv2 `predecessor`/`successor`/`replace()` | Second-life passport linked to the original; the original is frozen on-chain |
| `dataUri` (`DCAP__UriPrefix`) | Anyone holding only the contract address can fetch the passport |

Payloads are sent already canonicalised with JCS (RFC 8785), so the anchored checksum is exactly SHA-256(JCS(payload)). Writes are queued one at a time, because the Registry does not support parallel registrations.

**Why a verifiable record matters here.** The SoH is written by many independent parties over many years, and every one of them has a reason to round it up. The Registry keeps the JSON off-chain, so the PoC includes a **tamper lab** that rewrites the SoH directly in the Registry's own storage. Every reader immediately sees a red "changed after anchoring" banner, because the on-chain checksum and the workshop's signature no longer match. VoltPass also refuses to write a new version on top of a tampered one.

**Architecture and security.** The VoltPass server never holds an organisation's key. Every write is *prepare → sign → commit*: the server returns the exact event payload, the organisation signs it (EIP-191) in the browser or in its own system via the REST API, and the server anchors it only if the signature matches a key published in that organisation's Organization TAR, the role may record that event, the data passes the profile's schema, and the passport has not changed meanwhile. Keys are created on the device with proof of possession; revoking one anchors a new Organization TAR version, and events signed earlier stay valid. Sealed sections open only to signed-in organisations whose role has access. Evidence files are stored by SHA-256 inside the signed event. The verifier is a framework-free module used by the web app, a stand-alone CLI and the public `/verify` API.

**Status.** Working: everything above, plus a documented REST API (OpenAPI 3) with API keys for workshop benches and dealer systems, a phone QR scanner and the CLI verifier. Beyond anchoring: an on-chain proof explorer reading the contract's own `Updated`/`Transferred` events (transaction, block, gas per version), portable Battery Health Certificates that banks verify against the Registry and contract, and Merkle selective disclosure of single sealed fields. Tests: 9 unit tests, 27 end-to-end checks against the real Registry and chain, and 14 HTTP API checks, all run by GitHub Actions on every push. Tested on the local chain; switching to Etherlink Shadownet means changing three values. PoC simplifications: browser keys are kept in local storage (a pilot would use passkeys or hardware keys; the protocol is unchanged), and a demo mode offers one-click sign-in. Planned for the pilot: BMS read-out import (OBD), and an EU DPP-registry identifier field.

**Run it.** `docker compose up -d --build`, open http://localhost:3000, click **Run the demo battery**. The README walks through all steps in about 5 minutes.

## 2. Market potential

**Who uses it, who pays.**

| Segment | Pain | Pays for |
|---|---|---|
| Used-EV importers and dealers (Kosovo first) | Cannot prove battery value; buyers discount every EV | Verified battery certificate per vehicle, ~€20–30 |
| Diagnostic workshops | Their test report is a PDF nobody trusts | SaaS seat (~€49/month); they resell the anchored test |
| Leasing companies, banks, insurers | Cannot value the battery behind a used-EV loan or policy | API access per check |
| Battery repurposers and recyclers | Need composition and dismantling data, and proof of origin for second-life products | Access to sealed sections; passports for second-life products |
| Battery makers and importers (from 2027) | Legal obligation to provide an Art. 77 passport | Passport issuance per battery |

**Size of the opportunity.** Kosovo imported 44,207 vehicles in 2025; the Energy Strategy 2022–2031 targets 15,000 EVs by 2031. The larger market is regional and EU-wide: every EV, LMT and industrial battery placed on the EU market from February 2027 needs a passport, and the used-EV trade from the EU into the Western Balkans grows with each year of EV sales. VoltPass starts in the after-sales segment, which OEM-run passports do not cover well, because independent workshops and importers need to write to them.

**What people use today.** Workshop PDF reports, the dealer's word, or nothing. OEM apps show SoH only to the current owner, and only for some brands.

**Reaching the first users.** Kosovo's used-car trade is concentrated in a few hubs (Prishtina, Fushë Kosovë, Ferizaj, Prizren), and dealers already pay for vehicle history reports. Channels: one diagnostic workshop as the anchor partner, 2–3 dealers it already serves, the Kosovo Chamber of Commerce, and a leasing company that needs battery valuation.

**Pilot (3 months).** 1 workshop + 2 dealers + 1 solar installer for second life; 50 vehicles; Etherlink testnet, then mainnet. Success metrics: % of listings with a verified passport, price difference vs. unverified listings, time to sale.

## 3. Innovation and impact

**What is new.**
* **Verification against the chain, not against the provider.** The reader re-hashes every version and asks the TAR contract directly. Even a compromised Registry operator cannot rewrite history unnoticed, and the tamper lab demonstrates this live.
* **A passport that keeps living after the sale.** Every SoH test, import and repair is an anchored, signed version, so the buyer sees a verifiable degradation curve, not a single number.
* **Multi-party authorship on a single-wallet Registry.** Organization TARs publish each actor's device keys, and every event is signed on the actor's own device. The record shows who wrote each line, not only that it existed, and the operator cannot write in anyone's name.
* **Annex XIII access levels without a second database.** Restricted sections are anchored as salted digests. Authorised readers check the disclosed data in their own browser; the public only sees that the section exists and has not changed.
* **Second life as a first-class on-chain event.** DCAPv2 `replace()` freezes the original and links it to its successor, which maps one-to-one onto Art. 77(6).

**Who benefits.** Buyers (fair price, safety), honest dealers and workshops (a selling point), banks and insurers (collateral value), recyclers (safe dismantling, material recovery), and regulators (an audit trail). Kosovo gains an EU-compatible battery data trail ahead of aligning with EU rules.

**How impact can be measured.** Share of EV listings with a verified passport; price premium of verified vs. unverified vehicles; batteries routed to second life instead of export as waste; kg of Li/Ni/Co recovered with verified composition; disputes resolved by the anchored record.
