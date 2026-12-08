/**
 * Client for the Compellio Registry API (DCAP.Web, github.com/compellio/DCAP.Web).
 *
 * Every payload is sent already canonicalised with JCS (RFC 8785). The Registry hashes the
 * request body as received, so the checksum it anchors on-chain equals SHA-256(JCS(payload)),
 * which any reader can recompute independently.
 */
import { config } from "./config";
import { jcs } from "./canonical";
import { logCall } from "./db";

export type Tar<T = unknown> = {
  id: string;
  receipt: string;
  data: T;
  checksum: string;
  version: number;
  _sdHashes: unknown;
};

export class RegistryError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

// The Registry does not support parallel registrations: serialise every write.
let writeQueue: Promise<unknown> = Promise.resolve();
function serialised<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.catch(() => undefined);
  return run;
}

async function call<T>(method: string, path: string, body?: unknown, note?: string): Promise<T | null> {
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(config.registryUrl + path, {
      method,
      headers: body === undefined ? { accept: "application/json" } : { "content-type": "application/json", accept: "application/json" },
      body: body === undefined ? undefined : jcs(body),
      cache: "no-store",
    });
  } catch (e) {
    logCall({ target: "registry", method, path, ms: Date.now() - started, note: "unreachable" });
    throw new RegistryError(`Registry API unreachable at ${config.registryUrl}: ${(e as Error).message}`);
  }
  logCall({ target: "registry", method, path, status: res.status, ms: Date.now() - started, note });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new RegistryError(`Registry ${method} ${path} failed with ${res.status}: ${text.slice(0, 300)}`, res.status);
  }
  return (await res.json()) as T;
}

const enc = (id: string) => encodeURIComponent(id);

export const registry = {
  /** POST /TAR: registers a new TAR (deploys one DCAPv2 contract) and returns version 1. */
  create<T>(data: T, note?: string): Promise<Tar<T>> {
    return serialised(async () => {
      const tar = await call<Tar<T>>("POST", "/TAR", data, note);
      if (!tar) throw new RegistryError("Registry returned no TAR");
      return tar;
    });
  },

  /** PUT /TAR/{id}: anchors a new version of an existing TAR (contract push). */
  update<T>(id: string, data: T, note?: string): Promise<Tar<T>> {
    return serialised(async () => {
      const tar = await call<Tar<T>>("PUT", `/TAR/${enc(id)}`, data, note);
      if (!tar) throw new RegistryError(`TAR ${id} not found`, 404);
      return tar;
    });
  },

  /** GET /TAR/{id}: latest version. */
  get<T>(id: string, note?: string): Promise<Tar<T> | null> {
    return call<Tar<T>>("GET", `/TAR/${enc(id)}`, undefined, note);
  },

  /** GET /TAR/version/{id}:{n}: a specific version. Earlier versions always stay readable. */
  getVersion<T>(id: string, version: number, note?: string): Promise<Tar<T> | null> {
    return call<Tar<T>>("GET", `/TAR/version/${enc(`${id}:${version}`)}`, undefined, note);
  },

  /**
   * POST /TAR/find: full-text match on the stored payloads. Returns every matching version,
   * so the result is reduced to the latest version per TAR id.
   */
  async find<T>(value: string, note?: string): Promise<Tar<T>[]> {
    const all = (await call<Tar<T>[]>("POST", "/TAR/find", { q: value }, note)) ?? [];
    const latest = new Map<string, Tar<T>>();
    for (const t of all) {
      const prev = latest.get(t.id);
      if (!prev || t.version > prev.version) latest.set(t.id, t);
    }
    return [...latest.values()];
  },
};
