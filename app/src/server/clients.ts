import { createChainClient } from "@/core/chain";
import { createRegistryClient } from "@/core/registry";
import { verifyPassport as coreVerify } from "@/core/verify";
import { config } from "./config";
import { logCall } from "./db";

/** Server-side Registry and chain clients; every call is written to the API log (Trust console). */
export const registry = createRegistryClient({ baseUrl: config.registryUrl, log: logCall });
export const chain = createChainClient({ rpcUrl: config.chainRpcUrl, log: logCall, ownerKey: config.registryWalletKey });

export const verifyPassport = (tarId: string) => coreVerify(tarId, { registry, chain });
