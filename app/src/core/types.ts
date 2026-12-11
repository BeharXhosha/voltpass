export type Role = "manufacturer" | "workshop" | "customs" | "repurposer" | "recycler" | "authority";

export type Actor = {
  /** TAR id of the organisation's own record (holds its public keys) */
  orgTar: string;
  name: string;
  role: Role;
  country: string;
};

export type EventType =
  | "ISSUED"
  | "INSTALLED"
  | "SOH_TEST"
  | "EXPORTED"
  | "IMPORTED"
  | "REPAIR"
  | "OWNERSHIP_TRANSFER"
  | "REPURPOSED"
  | "REPURPOSED_FROM"
  | "RECYCLED";

/** A file (test report, customs declaration…) whose SHA-256 is anchored with the event. */
export type Evidence = {
  name: string;
  mediaType: string;
  size: number;
  sha256: string;
  /** where a reader can download it (served by the issuer; the hash is what proves it) */
  url: string;
};

/** The part of an event that is signed. */
export type EventDraft = {
  seq: number;
  type: EventType;
  at: string;
  actor: Actor;
  data: Record<string, unknown>;
  /** on-chain checksum of the version this event is appended to (null for the first) */
  prevChecksum: string | null;
};

export type PassportEvent = EventDraft & {
  /** EIP-191 signature by one of the actor's device keys over JCS(draft) */
  signature: string;
};

export type SealedRef = {
  section: "composition" | "dueDiligence" | "dismantling";
  audience: "legitimate-interest" | "authorities";
  digest: string;
  /** Merkle root over the section's fields (per-field salts): lets a holder disclose one field with a proof. */
  merkleRoot?: string;
  fields?: number;
};

export type BatteryStatus = "original" | "repurposed" | "waste" | "recycled";
export type BatteryCategory = "EV" | "LMT" | "INDUSTRIAL";

export type BatteryPassport = {
  "@context": string;
  "@type": "BatteryPassport";
  passportId: string;
  regulation: "Regulation (EU) 2023/1542, Art. 77 and Annex XIII";
  status: BatteryStatus;
  battery: {
    serial: string;
    model: string;
    category: BatteryCategory;
    chemistry: string;
    ratedCapacityKWh: number;
    nominalVoltageV: number;
    weightKg: number;
    expectedLifetimeCycles: number;
    manufacturedAt: string;
    manufacturingPlace: string;
  };
  /** Public sourcing summary (supplier and origin of the cells). Detailed due diligence stays sealed. */
  sourcing?: { cellSupplier: string; cellOriginCountry: string; cathodeOriginCountry?: string } | null;
  /** Current holder after the last recorded ownership transfer (a business name or "private owner"). */
  holder?: string | null;
  manufacturer: Actor;
  carbonFootprint: { kgCO2ePerKWh: number; performanceClass: string };
  recycledContent: { cobaltPct: number; lithiumPct: number; nickelPct: number; leadPct: number };
  hazardousSubstances: string[];
  vehicle: { vin: string; make: string; model: string } | null;
  /** Where the battery is installed: a vehicle (EV), an e-bike / e-scooter (LMT) or a site (industrial). */
  installedIn?: { kind: "vehicle" | "lmt" | "site"; id: string; make: string; model: string; location?: string } | null;
  stateOfHealth: { pct: number; measuredAt: string; by: string; cycles: number; socPct?: number; method?: string } | null;
  sealed: SealedRef[];
  links: { predecessor: string | null; successor: string | null };
  events: PassportEvent[];
};

/** A signing key registered for an organisation (one per device / integration). */
export type OrgKey = {
  address: string;
  label: string;
  addedAt: string;
  revokedAt?: string | null;
};

/** Payload of an Organization TAR. Every key change is a new anchored version. */
export type OrganizationRecord = {
  "@context": string;
  "@type": "Organization";
  orgId: string;
  "schema:name": string;
  "schema:addressCountry": string;
  role: Role;
  "tar:organization_key": { "tar:public_key": string; "tar:issued": string };
  keys: OrgKey[];
};

/** Something the client has to sign before the server anchors it. */
export type SigningRequest = { id: string; draft: EventDraft; payload: string };
