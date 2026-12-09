import { publishedSchemas } from "@/core/schema";

const json = (schema: object) => ({ "application/json": { schema } });
const ref = (n: string) => ({ $ref: `#/components/schemas/${n}` });
const tarId = { name: "id", in: "path", required: true, description: "TAR id, URL-encoded (urn:tar:eip155.<chain>:<contract>)", schema: { type: "string" } };
const ok = (description: string, schema: object = { type: "object" }) => ({ description, content: json(schema) });
const err = { description: "Error", content: json(ref("Error")) };

export function openApiSpec(serverUrl: string) {
  const schemas = publishedSchemas();
  return {
    openapi: "3.0.3",
    info: {
      title: "VoltPass API",
      version: "1.0.0",
      description:
        "Battery passports (Regulation (EU) 2023/1542, Art. 77) anchored as TARs in the Compellio Registry.\n\n" +
        "Writes are two-step: PREPARE returns an event draft and the exact `payload` string; the organisation signs it with one of its own " +
        "registered keys (EIP-191 personal_sign) and COMMITs the signature. The server never holds organisation keys.\n\n" +
        "Reads and verification are public. Authenticate writes with `Authorization: Bearer <API key>` (created on the Account page).",
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: { apiKey: { type: "http", scheme: "bearer" } },
      schemas: {
        Error: { type: "object", properties: { error: { type: "string" } } },
        Prepared: {
          type: "object",
          properties: {
            opId: { type: "string" },
            request: { type: "object", properties: { id: { type: "string" }, draft: { type: "object" }, payload: { type: "string", description: "Sign exactly this string (EIP-191)" } } },
          },
        },
        Committed: {
          type: "object",
          properties: { done: { type: "boolean" }, tarId: { type: "string" }, version: { type: "integer" }, next: ref("Prepared") },
        },
        IssueInput: schemas.issueInput,
        Evidence: { type: "object", properties: { name: { type: "string" }, mediaType: { type: "string" }, size: { type: "integer" }, sha256: { type: "string" }, url: { type: "string" } } },
        ...Object.fromEntries(Object.entries(schemas.eventData).map(([k, v]) => [`EventData_${k}`, v])),
      },
    },
    paths: {
      "/passports": {
        get: { summary: "Find a passport by VIN / serial / TAR id (?q=), or list passports issued through this node", parameters: [{ name: "q", in: "query", schema: { type: "string" } }], responses: { 200: ok("Result"), 404: err } },
        post: { summary: "PREPARE a new passport (manufacturer)", security: [{ apiKey: [] }], requestBody: { content: json({ type: "object", properties: { input: ref("IssueInput") } }) }, responses: { 201: ok("Draft to sign", ref("Prepared")), 400: err, 403: err } },
      },
      "/passports/{id}": { get: { summary: "Latest passport version from the Compellio Registry", parameters: [tarId], responses: { 200: ok("TAR"), 404: err } } },
      "/passports/{id}/verify": { get: { summary: "Independent verification against the TAR contract (every version, signatures, schema, hash chain)", parameters: [tarId], responses: { 200: ok("Verification") } } },
      "/passports/{id}/chain": { get: { summary: "On-chain history of the TAR contract: anchoring transaction, block, time and gas per version (DCAPv2 Updated/Transferred events)", parameters: [tarId], responses: { 200: ok("Chain history") } } },
      "/passports/{id}/certificate": { get: { summary: "Battery Health Certificate (JSON) for a State-of-Health test: the signed event plus where it is anchored. ?version=n, default latest test", parameters: [tarId], responses: { 200: ok("Certificate") } } },
      "/certificates/verify": { post: { summary: "Verify a Battery Health Certificate against the Registry and the TAR contract (public)", requestBody: { content: { "application/json": { schema: { type: "object" } } } }, responses: { 200: ok("Certificate verification") } } },
      "/ledger": { get: { summary: "Latest anchoring transactions across all TAR contracts on the chain", responses: { 200: ok("Ledger") } } },
      "/passports/{id}/events": {
        post: {
          summary: "PREPARE a lifecycle event",
          description: `Allowed event types per role: ${JSON.stringify(schemas.eventRoles)}`,
          security: [{ apiKey: [] }],
          parameters: [tarId],
          requestBody: { content: json({ type: "object", required: ["type", "data"], properties: { type: { type: "string", enum: Object.keys(schemas.eventData) }, data: { type: "object", description: "See EventData_<type> schemas. Optional `at` (ISO date) for when it happened." } } }) },
          responses: { 201: ok("Draft to sign", ref("Prepared")), 400: err, 403: err, 409: err },
        },
      },
      "/passports/{id}/repurpose": {
        post: { summary: "PREPARE a second life (repurposer). Commit returns `next` to close the original.", security: [{ apiKey: [] }], parameters: [tarId], requestBody: { content: json({ type: "object", properties: { model: { type: "string" }, ratedCapacityKWh: { type: "number" }, application: { type: "string" } } }) }, responses: { 201: ok("Draft to sign", ref("Prepared")) } },
      },
      "/passports/{id}/sealed/{section}": {
        get: { summary: "Open a sealed section (Annex XIII access level). Returns data + salt to recompute the anchored digest.", security: [{ apiKey: [] }], parameters: [tarId, { name: "section", in: "path", required: true, schema: { type: "string", enum: ["composition", "dismantling", "dueDiligence"] } }], responses: { 200: ok("Section"), 401: err, 403: err } },
      },
      "/ops/{opId}/commit": {
        post: { summary: "COMMIT a prepared operation with the signature over request.payload", security: [{ apiKey: [] }], parameters: [{ name: "opId", in: "path", required: true, schema: { type: "string" } }], requestBody: { content: json({ type: "object", properties: { signature: { type: "string" } } }) }, responses: { 200: ok("Anchored", ref("Committed")), 401: err, 409: err } },
      },
      "/evidence": { post: { summary: "Upload an evidence file (multipart `file`). Include the returned object in event data `evidence`.", security: [{ apiKey: [] }], requestBody: { content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" } } } } } }, responses: { 201: ok("Evidence", ref("Evidence")) } } },
      "/evidence/{sha256}": { get: { summary: "Download an evidence file by its SHA-256", parameters: [{ name: "sha256", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "File" } } } },
      "/me": { get: { summary: "The authenticated organisation and its published signing keys", security: [{ apiKey: [] }], responses: { 200: ok("Organisation") } } },
      "/me/keys": { post: { summary: "Register a device signing key (proof of possession). Anchors a new Organization TAR version.", security: [{ apiKey: [] }], requestBody: { content: json({ type: "object", properties: { address: { type: "string" }, label: { type: "string" }, timestamp: { type: "string" }, proof: { type: "string" } } }) }, responses: { 201: ok("Keys") } } },
      "/me/keys/{address}": { delete: { summary: "Revoke a signing key", security: [{ apiKey: [] }], parameters: [{ name: "address", in: "path", required: true, schema: { type: "string" } }], responses: { 200: ok("Keys") } } },
    },
  };
}
