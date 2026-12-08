/**
 * TAR Profiles. In the Compellio model a record points (in its @context) to a profile TAR that
 * describes its type. VoltPass registers:
 *   1. the root asset schema (as in the DCAP.Web README, "Data initialization")
 *   2. the Battery Passport profile, whose @context imports the root schema by TAR id
 * Every organisation record and every battery passport then points to the Battery Passport profile.
 */
import { registry } from "./clients";
import { getSetting, setSetting } from "./db";
import { publishedSchemas } from "@/core/schema";

const ROOT_SCHEMA = {
  "@context": {
    "@version": 1.1,
    foaf: "http://xmlns.com/foaf/0.1/",
    schema: "http://schema.org/",
    skos: "http://www.w3.org/2004/02/skos/core#",
    xsd: "http://www.w3.org/2001/XMLSchema#",
    rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    organization_key: {
      "@id": "https://gateway.satp.ietf.org/asset_schema_org_key",
      "@context": {
        public_key: { "@id": "https://gateway.satp.ietf.org/asset_schema_pub_key", "@type": "schema:string" },
        issued: { "@id": "https://gateway.satp.ietf.org/asset_schema_key_issued", "@type": "schema:string" },
      },
    },
    qualities: { "@id": "https://gateway.satp.ietf.org/asset_schema_qualities" },
  },
  "@id": "https://gateway.satp.ietf.org/asset_schema/",
};

const BP = "https://voltpass.example/profile/battery#";

function batteryProfile(rootTarId: string) {
  return {
    "@context": [
      rootTarId,
      {
        "@version": 1.1,
        asset_schema: "https://gateway.satp.ietf.org/asset_schema/",
        bp: BP,
        BatteryPassport: { "@id": `${BP}BatteryPassport` },
        Organization: { "@id": "schema:Organization" },
        passportId: { "@id": `${BP}passportId`, "@type": "schema:string" },
        regulation: { "@id": `${BP}regulation`, "@type": "schema:string" },
        status: { "@id": `${BP}status`, "@type": "schema:string" },
        battery: { "@id": `${BP}battery` },
        manufacturer: { "@id": `${BP}manufacturer` },
        carbonFootprint: { "@id": `${BP}carbonFootprint` },
        recycledContent: { "@id": `${BP}recycledContent` },
        hazardousSubstances: { "@id": `${BP}hazardousSubstances`, "@container": "@set" },
        vehicle: { "@id": `${BP}vehicle` },
        stateOfHealth: { "@id": `${BP}stateOfHealth` },
        sealed: { "@id": `${BP}sealedSection`, "@container": "@set" },
        links: { "@id": `${BP}links` },
        events: { "@id": `${BP}lifecycleEvent`, "@container": "@list" },
        keys: { "@id": `${BP}signingKey`, "@container": "@set" },
        evidence: { "@id": `${BP}evidence`, "@container": "@set" },
      },
    ],
    "@id": "https://voltpass.example/profile/battery",
    "schema:version": "2.0",
    "bp:schemas": publishedSchemas(),
    "schema:title": "VoltPass Battery Passport profile (Regulation (EU) 2023/1542, Annex XIII)",
    "schema:organization": {
      "@id": "https://voltpass.example/",
      "schema:name": "VoltPass (BlockJump Challenge 2 PoC)",
    },
    "tar:qualities": {
      owner_transferability: "non transferable",
      network_transferability: "evm_compatible_network",
      access_levels: {
        public: "Annex XIII(1): model, chemistry, capacity, carbon footprint, recycled content, hazardous substances",
        "legitimate-interest": "Annex XIII(2)-(3): detailed composition, dismantling, state of health history",
        authorities: "Annex XIII(4): due diligence and test reports",
      },
      signatures: "Every lifecycle event is signed (EIP-191 over JCS(event)) by a key listed in the actor's Organization TAR.",
      jurisdiction: { ownerJurisdictionScope: { law: "Regulation (EU) 2023/1542", territory: "EU / Kosovo (EU candidate)" } },
    },
  };
}

export async function ensureProfiles(): Promise<{ root: string; battery: string }> {
  let root = getSetting("profile.root");
  let battery = getSetting("profile.battery.v2");
  if (root && battery) {
    // the Registry might have been reset since: check the profile still exists
    const still = await registry.get(battery, "check Battery profile");
    if (still) return { root, battery };
  }
  root = (await registry.create(ROOT_SCHEMA, "register root asset schema profile")).id;
  setSetting("profile.root", root);
  battery = (await registry.create(batteryProfile(root), "register Battery Passport profile")).id;
  setSetting("profile.battery.v2", battery);
  return { root, battery };
}

export function profileIds() {
  return { root: getSetting("profile.root"), battery: getSetting("profile.battery.v2") };
}
