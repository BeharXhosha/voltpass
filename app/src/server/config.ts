export const config = {
  /** Compellio Registry API (DCAP.Web) base URL, including /api/v1 */
  registryUrl: process.env.REGISTRY_URL ?? "http://localhost:6060/api/v1",
  /** Registry URL as a browser reaches it (for Swagger links). */
  publicRegistryUrl: process.env.PUBLIC_REGISTRY_URL ?? "http://localhost:6060",
  /** JSON-RPC endpoint of the chain the Registry anchors to. Used for independent verification. */
  chainRpcUrl: process.env.CHAIN_RPC_URL ?? "http://localhost:8545",
  /**
   * Key of the wallet the Registry deploys TAR contracts with. Only needed for the
   * DCAPv2 `replace(successor)` call (second-life link), because only the contract owner may call it.
   * Default: Anvil's publicly known dev key. Never use it on a live network.
   */
  registryWalletKey:
    process.env.REGISTRY_WALLET_KEY ??
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  /** Human-readable name of the network the passports are anchored on. */
  chainName: process.env.CHAIN_NAME ?? "Local EVM chain (Anvil)",
  /** Optional block-explorer link for a transaction, with {hash} as placeholder (e.g. Etherlink Shadownet explorer). */
  explorerTxUrl: process.env.EXPLORER_TX_URL ?? "",
  /** First block to scan for contract events (set it on long public chains to keep log queries small). */
  chainFromBlock: Number(process.env.CHAIN_FROM_BLOCK ?? 0),
  /** Public base URL of this app, encoded in passport QR codes. */
  publicUrl: process.env.PUBLIC_URL ?? "http://localhost:3000",
  /** SQLite file for the app's own off-chain data (org keys, sealed sections, listings, API log). */
  dbPath: process.env.DB_PATH ?? "./data/voltpass.db",
  /** Optional: path where the Registry keeps its off-chain JSON (for the tamper lab). */
  registryDataDir: process.env.REGISTRY_DATA_DIR ?? "",
  /** Where uploaded evidence files are stored (content-addressed by SHA-256). */
  evidenceDir: process.env.EVIDENCE_DIR ?? "./data/evidence",
  /** Demo mode: shows demo accounts on the sign-in page and enables the demo seed and tamper lab. */
  demoMode: (process.env.DEMO_MODE ?? "true") !== "false",
  /** Password of the demo organisation accounts. */
  demoPassword: process.env.DEMO_PASSWORD ?? "voltpass-demo",
};
