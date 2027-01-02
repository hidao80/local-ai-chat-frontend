import { type IDBPDatabase, openDB } from "idb";
import { apiConfigSchema, DEFAULT_CONFIG } from "./apiConfig";
import { ensureObjectStore, runInOrder, runInStore } from "./idb";
import {
  canEncrypt,
  decryptJson,
  type Encrypted,
  encryptJson,
} from "./keyCrypto";
import { z } from "./zod";

const storedConfigSchema = apiConfigSchema.extend({
  /** Legacy single key, moved to its provider's slot by `migrateApiKey`. */
  apiKey: z.string().optional().catch(undefined),
  systemPrompts: z
    .record(z.string(), z.string().catch(""))
    .catch({})
    .optional(),
  lang: z.string().optional().catch(undefined),
  dark: z.boolean().optional().catch(undefined),
});
export type StoredConfig = z.infer<typeof storedConfigSchema>;

/** A record as read from IndexedDB, before its fields are validated. */
const storedRecordSchema = z.record(z.string(), z.unknown()).catch({});
type StoredRecord = z.infer<typeof storedRecordSchema>;

/**
 * Validate a config read from IndexedDB, keeping every usable field.
 * `provider` and `endpoint` belong together: if either is invalid, both go back
 * to the default along with what depends on them, so a key is never sent to an
 * endpoint it was not configured with.
 */
function parseStoredConfig(stored: StoredRecord): StoredConfig {
  const result = storedConfigSchema.safeParse(stored);
  if (result.success) return result.data;
  return storedConfigSchema.parse({
    ...stored,
    endpoint: DEFAULT_CONFIG.endpoint,
    provider: DEFAULT_CONFIG.provider,
    apiKey: undefined,
    model: undefined,
    reasoningSupport: undefined,
    reasoningEnabled: undefined,
  });
}

const DB_NAME = "ai-chat-config";
const STORE_NAME = "config";
const CONFIG_KEY = "main";

/** Open (and lazily create) the `ai-chat-config` IndexedDB database. */
function openConfigDB(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, 1, {
    upgrade: (db) => ensureObjectStore(db, STORE_NAME),
  });
}

/**
 * Queue for whole saves and loads. Encryption runs before the write, outside
 * the transaction, so `runInStore`'s own queue alone would not keep call order:
 * a slow save could bring back keys that were forgotten after it.
 */
const configQueue = {};

/** `record` without API keys, in any form they are stored in. */
function withoutApiKeys(record: StoredRecord): StoredRecord {
  const { apiKeys, apiKey, encryptedApiKeys, ...rest } = record;
  return rest;
}

/** Whether `record` holds API keys (or the legacy single key) as plain text. */
function hasPlainApiKeys(record: StoredRecord): boolean {
  return record.apiKeys !== undefined || record.apiKey !== undefined;
}

/**
 * The config as written to IndexedDB: API keys (and the legacy single key) are
 * dropped when the user opted out of saving them, and encrypted otherwise.
 * They stay plain text only where the browser offers no encryption (a page
 * opened over http from another device), which Settings tells the user.
 */
async function toPersisted(config: StoredRecord): Promise<StoredRecord> {
  if (config.saveApiKeys === false) return withoutApiKeys(config);
  if (!hasPlainApiKeys(config) || !canEncrypt()) return config;
  const { apiKeys, apiKey } = config;
  return {
    ...withoutApiKeys(config),
    encryptedApiKeys: await encryptJson({ apiKeys, apiKey }),
  };
}

/**
 * The stored record with its API keys decrypted. Keys that cannot be decrypted
 * are left out, so the rest of the config still loads.
 */
async function decryptApiKeys(record: StoredRecord): Promise<StoredRecord> {
  if (record.encryptedApiKeys === undefined) return record;
  try {
    const keys = await decryptJson(record.encryptedApiKeys as Encrypted);
    return { ...withoutApiKeys(record), ...storedRecordSchema.parse(keys) };
  } catch {
    return withoutApiKeys(record);
  }
}

/**
 * Replace a record holding plain-text API keys (saved by an older version) with
 * its encrypted form, unless it has changed since it was read.
 */
async function encryptStoredApiKeys(record: StoredRecord): Promise<void> {
  const persisted = await toPersisted(record);
  await runInStore(openConfigDB, STORE_NAME, "readwrite", async (store) => {
    const current = await store.get(CONFIG_KEY);
    if (JSON.stringify(current) === JSON.stringify(record)) {
      await store.put(persisted, CONFIG_KEY);
    }
  });
}

/** Persist the app config (API settings, system prompts, language, theme) to IndexedDB. */
export async function saveConfigToDB(config: StoredConfig): Promise<void> {
  await runInOrder(configQueue, async () => {
    const persisted = await toPersisted(config);
    await runInStore(openConfigDB, STORE_NAME, "readwrite", (store) =>
      store.put(persisted, CONFIG_KEY),
    );
  });
}

/**
 * Remove the stored API keys right away (the user turned off "save API keys"),
 * recording `saveApiKeys: false` in the stored config. Does nothing when no
 * config is stored. The read and the write share one transaction.
 */
export async function forgetStoredApiKeys(): Promise<void> {
  await runInOrder(configQueue, () =>
    runInStore(openConfigDB, STORE_NAME, "readwrite", async (store) => {
      const stored: StoredRecord | undefined = await store.get(CONFIG_KEY);
      if (stored) {
        await store.put(
          { ...withoutApiKeys(stored), saveApiKeys: false },
          CONFIG_KEY,
        );
      }
    }),
  );
}

/**
 * Load the persisted app config from IndexedDB, or null if nothing is stored.
 * API keys found as plain text are then encrypted in place.
 */
export function loadConfigFromDB(): Promise<StoredConfig | null> {
  return runInOrder(configQueue, async () => {
    const stored: unknown = await runInStore(
      openConfigDB,
      STORE_NAME,
      "readonly",
      (store) => store.get(CONFIG_KEY),
    );
    if (stored === undefined) return null;
    const record = storedRecordSchema.parse(stored);
    if (hasPlainApiKeys(record) && canEncrypt()) {
      // Not awaited: the config is usable either way, and the next save encrypts too
      runInOrder(configQueue, () => encryptStoredApiKeys(record)).catch(
        () => {},
      );
    }
    return parseStoredConfig(await decryptApiKeys(record));
  });
}
