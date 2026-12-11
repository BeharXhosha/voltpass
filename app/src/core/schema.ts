/**
 * Validation schemas for passport input and lifecycle event data.
 * The same schemas validate API input on the server and are published (as JSON Schema)
 * inside the Battery Passport TAR Profile, so third parties can validate passports too.
 */
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import type { EventType, Role } from "./types";

const pct = z.number().min(0).max(100);
const nonEmpty = z.string().trim().min(1).max(200);
const VIN = z.string().trim().toUpperCase().regex(/^[A-HJ-NPR-Z0-9]{17}$/, "VIN must be 17 characters (no I, O, Q)");

export const EvidenceSchema = z.object({
  name: nonEmpty,
  mediaType: z.string().max(100),
  size: z.number().int().nonnegative().max(20_000_000),
  sha256: z.string().regex(/^0x[0-9a-f]{64}$/),
  url: z.string().max(500),
});

export const IssueInputSchema = z.object({
  serial: z.string().trim().min(3).max(64),
  model: nonEmpty,
  category: z.enum(["EV", "LMT", "INDUSTRIAL"]),
  chemistry: nonEmpty,
  ratedCapacityKWh: z.number().positive().max(10_000),
  nominalVoltageV: z.number().positive().max(2_000),
  weightKg: z.number().positive().max(50_000),
  expectedLifetimeCycles: z.number().int().positive().max(100_000),
  manufacturingPlace: nonEmpty,
  carbonKgCO2ePerKWh: z.number().nonnegative().max(1_000),
  recycledContent: z.object({ cobaltPct: pct, lithiumPct: pct, nickelPct: pct, leadPct: pct }),
  hazardousSubstances: z.array(nonEmpty).max(30),
  composition: z.record(z.number().nonnegative()),
  dismantling: z.array(z.string().max(500)).max(50),
  dueDiligence: z.record(z.unknown()),
  sourcing: z.object({ cellSupplier: nonEmpty, cellOriginCountry: z.string().length(2), cathodeOriginCountry: z.string().length(2).optional() }).optional(),
});
export type IssueInput = z.infer<typeof IssueInputSchema>;

export const EventDataSchemas = {
  /**
   * Installation into the product that uses the battery. Art. 77 covers three categories, so the host is
   * a vehicle (EV, identified by VIN), a light means of transport (LMT: e-bike / e-scooter, by frame number)
   * or a site (industrial storage > 2 kWh, by site / asset ID).
   */
  INSTALLED: z
    .object({
      host: z.enum(["vehicle", "lmt", "site"]).default("vehicle"),
      vin: VIN.optional(),
      hostId: z.string().trim().min(3).max(64).optional(),
      /** vehicle or e-bike make, or the site operator */
      make: nonEmpty,
      /** vehicle or e-bike model, or the application (e.g. "home solar storage") */
      vehicleModel: nonEmpty,
      location: z.string().trim().max(200).optional(),
    })
    .superRefine((d, ctx) => {
      if (d.host === "vehicle" && !d.vin) ctx.addIssue({ code: "custom", path: ["vin"], message: "is required when the battery is installed in a vehicle" });
      if (d.host !== "vehicle" && !d.hostId) ctx.addIssue({ code: "custom", path: ["hostId"], message: d.host === "lmt" ? "(frame number) is required for an e-bike / e-scooter" : "(site or asset ID) is required for a stationary installation" });
    }),
  SOH_TEST: z.object({
    sohPct: pct,
    remainingKWh: z.number().nonnegative(),
    cycles: z.number().int().nonnegative(),
    odometerKm: z.number().int().nonnegative().optional(),
    /** State of Charge when the test was run (context for the measurement) */
    socPct: pct.optional(),
    method: nonEmpty,
    reportRef: nonEmpty,
    evidence: z.array(EvidenceSchema).max(5).optional(),
  }),
  IMPORTED: z.object({
    origin: z.string().length(2),
    declaration: nonEmpty,
    vin: VIN.optional(),
    evidence: z.array(EvidenceSchema).max(5).optional(),
  }),
  EXPORTED: z.object({ destination: z.string().length(2), declaration: nonEmpty }),
  REPAIR: z.object({ work: nonEmpty, partsReplaced: z.string().max(200).optional(), evidence: z.array(EvidenceSchema).max(5).optional() }),
  REPURPOSED: z.object({ successor: z.string(), successorPassport: nonEmpty, application: nonEmpty }),
  REPURPOSED_FROM: z.object({ predecessor: z.string(), predecessorPassport: nonEmpty, application: nonEmpty, sohAtRepurposingPct: pct }),
  RECYCLED: z.object({
    process: nonEmpty,
    recovered: z.record(z.number().nonnegative()),
    /** Input masses of the battery (from the sealed composition the recycler is entitled to read), for recovery rates. */
    input: z.record(z.number().nonnegative()).optional(),
    evidence: z.array(EvidenceSchema).max(5).optional(),
  }),
  OWNERSHIP_TRANSFER: z.object({
    fromHolder: nonEmpty,
    toHolder: nonEmpty,
    reason: z.enum(["sale", "lease", "fleet", "inheritance", "other"]),
    odometerKm: z.number().int().nonnegative().optional(),
    evidence: z.array(EvidenceSchema).max(5).optional(),
  }),
  ISSUED: z.object({ note: z.string().max(200) }),
} satisfies Record<EventType, z.ZodTypeAny>;

/** Where a battery of each Art. 77 category is installed. */
export const INSTALL_HOST: Record<"EV" | "LMT" | "INDUSTRIAL", "vehicle" | "lmt" | "site"> = { EV: "vehicle", LMT: "lmt", INDUSTRIAL: "site" };
export const HOST_LABEL = { vehicle: "vehicle", lmt: "e-bike / e-scooter", site: "stationary site" } as const;

/** Which roles may append which events. Enforced by the server, documented in the profile. */
export const EVENT_ROLES: Record<EventType, Role[]> = {
  ISSUED: ["manufacturer"],
  INSTALLED: ["manufacturer", "workshop"],
  SOH_TEST: ["workshop"],
  REPAIR: ["workshop"],
  OWNERSHIP_TRANSFER: ["workshop", "customs"],
  IMPORTED: ["customs"],
  EXPORTED: ["customs"],
  REPURPOSED: ["repurposer"],
  REPURPOSED_FROM: ["repurposer"],
  RECYCLED: ["recycler"],
};

export function validateEventData(type: EventType, data: unknown): Record<string, unknown> {
  const schema = EventDataSchemas[type];
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new Error(`Invalid ${type} data: ${first.path.join(".") || "(root)"} ${first.message}`);
  }
  return r.data as Record<string, unknown>;
}

/** JSON Schemas published in the Battery Passport TAR Profile. */
export function publishedSchemas() {
  return {
    issueInput: zodToJsonSchema(IssueInputSchema, { target: "jsonSchema7", $refStrategy: "none" }),
    eventData: Object.fromEntries(
      Object.entries(EventDataSchemas).map(([k, s]) => [k, zodToJsonSchema(s, { target: "jsonSchema7", $refStrategy: "none" })]),
    ),
    eventRoles: EVENT_ROLES,
  };
}
