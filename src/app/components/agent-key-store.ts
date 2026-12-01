/**
 * Keeps an Agent Pass key usable after a refresh on this device. The key is
 * encrypted by a browser key that cannot be exported, tied to one account and
 * one pass, and removed when the pass ends. It can never do more than the pass.
 */
export type StoredAgentKey = { readonly ruleId: number; readonly agentAddress: string; readonly secret: string };
type Row = { readonly key: CryptoKey; readonly iv: Uint8Array<ArrayBuffer>; readonly sealed: ArrayBuffer };

function store<T>(mode: IDBTransactionMode, run: (objects: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("telya-agent", 1);
    open.onupgradeneeded = () => { open.result.createObjectStore("keys"); };
    open.onerror = () => reject(new Error("Agent key storage is unavailable"));
    open.onsuccess = () => {
      const database = open.result;
      const transaction = database.transaction("keys", mode);
      const request = run(transaction.objectStore("keys"));
      transaction.oncomplete = () => { database.close(); resolve(request.result); };
      transaction.onerror = transaction.onabort = () => { database.close(); reject(new Error("Agent key storage failed")); };
    };
  });
}

const bound = (account: string) => new TextEncoder().encode(`telya-agent:${account}`);

export async function saveAgentKey(account: string, value: StoredAgentKey): Promise<void> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: bound(account) }, key, new TextEncoder().encode(JSON.stringify(value)));
  await store("readwrite", (objects) => objects.put({ key, iv, sealed } satisfies Row, account));
}

/** Returns the key only when it belongs to the exact pass Stellar reports as active. */
export async function loadAgentKey(account: string, pass: { readonly ruleId: number; readonly agentAddress: string }): Promise<StoredAgentKey | null> {
  try {
    const row = await store<Row | undefined>("readonly", (objects) => objects.get(account));
    if (!row) return null;
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: row.iv, additionalData: bound(account) }, row.key, row.sealed);
    const value = JSON.parse(new TextDecoder().decode(plain)) as StoredAgentKey;
    return value.ruleId === pass.ruleId && value.agentAddress === pass.agentAddress && /^S[A-Z2-7]{55}$/.test(value.secret) ? value : null;
  } catch {
    return null;
  }
}

export async function forgetAgentKey(account: string): Promise<void> {
  try { await store("readwrite", (objects) => objects.delete(account)); } catch { /* nothing usable is left without an active pass */ }
}

/** Signing out of this device leaves no agent key behind. */
export async function forgetAllAgentKeys(): Promise<void> {
  try { await store("readwrite", (objects) => objects.clear()); } catch { /* storage is unavailable, so nothing was kept */ }
}
