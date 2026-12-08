/**
 * Client for the Compellio Registry API (DCAP.Web, github.com/compellio/DCAP.Web).
 *
 * Every payload is sent already canonicalised with JCS (RFC 8785). The Registry hashes the
 * request body as received, so the checksum it anchors on-chain equals SHA-256(JCS(payload)).
 */
import { jcs } from "./canonical";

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

export type CallLogger = (entry: { target: "registry" | "chain"; method: string; path: string; status?: number; ms?: number; note?: string }) => void;

export type RegistryClient = ReturnType<typeof createRegistryClient>;

export function createRegistryClient(opts: { baseUrl: string; log?: CallLogger; retries?: number }) {
  const log = opts.log ?? (() => {});
  const retries = opts.retries ?? 2;

  // The Registry does not support parallel registrations: serialise every write.
  let writeQueue: Promise<unknown> = Promise.resolve();
  const serialised = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = writeQueue.then(fn, fn);
    writeQueue = run.catch(() => undefined);
    return run;
  };

  async function call<T>(method: string, path: string, body?: unknown, note?: string): Promise<T | null> {
    // reads are retried on network errors; writes are not (a retried write could anchor twice)
    const attempts = method === "GET" ? retries + 1 : 1;
    let lastErr: unknown;
    for (let a = 0; a < attempts; a++) {
      const started = Date.now();
      let res: Response;
      try {
        res = await fetch(opts.baseUrl + path, {
          method,
          headers: body === undefined ? { accept: "application/json" } : { "content-type": "application/json", accept: "application/json" },
          body: body === undefined ? undefined : jcs(body),
          cache: "no-store",
        });
      } catch (e) {
        lastErr = e;
        log({ target: "registry", method, path, ms: Date.now() - started, note: "unreachable" });
        await new Promise((r) => setTimeout(r, 300 * (a + 1)));
        continue;
      }
      log({ target: "registry", method, path, status: res.status, ms: Date.now() - started, note });
      if (res.status === 404) return null;
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new RegistryError(`Registry ${method} ${path} failed with ${res.status}: ${text.slice(0, 300)}`, res.status);
      }
      return (await res.json()) as T;
    }
    throw new RegistryError(`Registry API unreachable at ${opts.baseUrl}: ${(lastErr as Error)?.message}`);
  }

  const enc = (id: string) => encodeURIComponent(id);

  return {
    baseUrl: opts.baseUrl,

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

    /** POST /TAR/find: full-text match; reduced to the latest matching version per TAR id. */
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
}
