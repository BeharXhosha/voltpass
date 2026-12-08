export type Role = "manufacturer" | "workshop" | "customs" | "repurposer" | "recycler" | "authority";

export type Actor = {
  /** TAR id of the organisation's own record (holds its public key) */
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
  | "REPURPOSED"
  | "REPURPOSED_FROM"
  | "RECYCLED";

export type PassportEvent = {
  seq: number;
  type: EventType;
  at: string;
  actor: Actor;
  data: Record<string, unknown>;
  /** on-chain checksum of the version this event was appended to (null for the first) */
  prevChecksum: string | null;
  /** EIP-191 signature by the actor's key over JCS(event without `signature`) */
  signature: string;
};

export type SealedRef = {
  section: "composition" | "dueDiligence" | "dismantling";
  audience: "legitimate-interest" | "authorities";
  digest: string;
};

export type BatteryStatus = "original" | "repurposed" | "waste" | "recycled";

export type BatteryPassport = {
  "@context": string;
  "@type": "BatteryPassport";
  passportId: string;
  regulation: "Regulation (EU) 2023/1542, Art. 77 and Annex XIII";
  status: BatteryStatus;
  battery: {
    serial: string;
    model: string;
    category: "EV" | "LMT" | "INDUSTRIAL";
    chemistry: string;
    ratedCapacityKWh: number;
    nominalVoltageV: number;
    weightKg: number;
    expectedLifetimeCycles: number;
    manufacturedAt: string;
    manufacturingPlace: string;
  };
  manufacturer: Actor;
  carbonFootprint: { kgCO2ePerKWh: number; performanceClass: string };
  recycledContent: { cobaltPct: number; lithiumPct: number; nickelPct: number; leadPct: number };
  hazardousSubstances: string[];
  vehicle: { vin: string; make: string; model: string } | null;
  stateOfHealth: { pct: number; measuredAt: string; by: string; cycles: number } | null;
  sealed: SealedRef[];
  links: { predecessor: string | null; successor: string | null };
  events: PassportEvent[];
};

export type OrgRow = {
  id: string; name: string; role: Role; country: string;
  address: string; private_key: string; tar_id: string | null;
};
