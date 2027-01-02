import { type IDBPDatabase, openDB } from "idb";
import { apiConfigSchema, DEFAULT_CONFIG } from "./apiConfig";
import { ensureObjectStore, runInStore } from "./idb";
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

/**
 * Validate a config read from IndexedDB, keeping every usable field.
 * `provider` and `endpoint` belong together: if either is invalid, both go back
 * to the default along with what depends on them, so a key is never sent to an
 * endpoint it was not configured with.
 */
function parseStoredConfig(stored: unknown): StoredConfig {
  const result = storedConfigSchema.safeParse(stored);
  if (result.success) return result.data;
  return storedConfigSchema.parse({
    ...z.record(z.string(), z.unknown()).catch({}).parse(stored),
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

/** The config as written to IndexedDB: API keys (and the legacy single key) are dropped when the user opted out of saving them. */
function toPersisted(config: StoredConfig): StoredConfig {
  if (config.saveApiKeys !== false) return config;
  const { apiKeys, apiKey, ...rest } = config;
  return rest;
}

/** Persist the app config (API settings, system prompts, language, theme) to IndexedDB. */
export async function saveConfigToDB(config: StoredConfig): Promise<void> {
  await runInStore(openConfigDB, STORE_NAME, "readwrite", (store) =>
    store.put(toPersisted(config), CONFIG_KEY),
  );
}

/**
 * Remove the stored API keys right away (the user turned off "save API keys"),
 * recording `saveApiKeys: false` in the stored config. Does nothing when no
 * config is stored. The read and the write share one transaction.
 */
export async function forgetStoredApiKeys(): Promise<void> {
  await runInStore(openConfigDB, STORE_NAME, "readwrite", async (store) => {
    const stored: StoredConfig | undefined = await store.get(CONFIG_KEY);
    if (stored) {
      await store.put(
        toPersisted({ ...stored, saveApiKeys: false }),
        CONFIG_KEY,
      );
    }
  });
}

/** Load the persisted app config from IndexedDB, or null if nothing is stored. */
export async function loadConfigFromDB(): Promise<StoredConfig | null> {
  const stored: unknown = await runInStore(
    openConfigDB,
    STORE_NAME,
    "readonly",
    (store) => store.get(CONFIG_KEY),
  );
  return stored === undefined ? null : parseStoredConfig(stored);
}
