import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { openDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetStoredApiKeys,
  loadConfigFromDB,
  type StoredConfig,
  saveConfigToDB,
} from "./configStorage";

const DB_NAME = "ai-chat-config";

const config: StoredConfig = {
  endpoint: "http://localhost:11434",
  provider: "ollama",
  model: "llama3",
  reasoningEffort: "medium",
  systemPrompts: { "ollama-llama3": "You are helpful." },
  lang: "ja",
  dark: true,
};

/** Create the config DB at the given version without any object store. */
function createEmptyDB(version: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, version);
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

/** Store `value` as the config record, bypassing `saveConfigToDB`. */
async function storeRaw(value: unknown) {
  await saveConfigToDB(config);
  const db = await openDB(DB_NAME, 1);
  await db.put("config", value, "main");
  db.close();
}

/** The config record exactly as stored. */
async function readRaw(): Promise<Record<string, unknown>> {
  const db = await openDB(DB_NAME, 1);
  const record = await db.get("config", "main");
  db.close();
  return record;
}

/** Make the next object store call abort its transaction instead of running. */
function abortOn(method: "get" | "put") {
  vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (
    this: IDBObjectStore,
  ) {
    this.transaction.abort();
    return {} as IDBRequest;
  });
}

describe("configStorage", () => {
  beforeEach(() => {
    // Isolate the DB between tests
    globalThis.indexedDB = new IDBFactory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("API key encryption", () => {
    const withKey: StoredConfig = { ...config, apiKeys: { ollama: "secret" } };

    it("stores API keys encrypted with a key that cannot be exported", async () => {
      await saveConfigToDB(withKey);
      const raw = await readRaw();
      expect(raw).not.toHaveProperty("apiKeys");
      const { key, data } = raw.encryptedApiKeys as {
        key: CryptoKey;
        data: ArrayBuffer;
      };
      expect(key.extractable).toBe(false);
      expect(new TextDecoder().decode(data)).not.toContain("secret");
      expect(await loadConfigFromDB()).toEqual(withKey);
    });

    it.each([
      ["apiKeys", { apiKeys: { ollama: "secret" } }],
      ["the legacy apiKey", { apiKey: "secret" }],
    ])("encrypts %s stored as plain text on load", async (_, keys) => {
      await storeRaw({ ...config, ...keys });
      expect(await loadConfigFromDB()).toMatchObject(keys);
      // The next load waits for the encryption queued by the first one
      expect(await loadConfigFromDB()).toMatchObject(keys);
      const raw = await readRaw();
      expect(raw).toHaveProperty("encryptedApiKeys");
      expect(raw).not.toHaveProperty("apiKeys");
      expect(raw).not.toHaveProperty("apiKey");
    });

    it("does not bring back keys forgotten right after a save", async () => {
      const save = saveConfigToDB(withKey);
      await Promise.all([save, forgetStoredApiKeys()]);
      const raw = await readRaw();
      expect(raw).not.toHaveProperty("encryptedApiKeys");
      expect(raw.saveApiKeys).toBe(false);
    });

    it("keeps saves in call order", async () => {
      // The second save has nothing to encrypt, so it would overtake the first
      await Promise.all([saveConfigToDB(withKey), saveConfigToDB(config)]);
      expect(await loadConfigFromDB()).toEqual(config);
    });

    it("loads the rest of the config when the keys cannot be decrypted", async () => {
      await saveConfigToDB(withKey);
      const raw = await readRaw();
      await storeRaw({
        ...raw,
        encryptedApiKeys: {
          ...(raw.encryptedApiKeys as object),
          data: new ArrayBuffer(32),
        },
      });
      expect(await loadConfigFromDB()).toEqual(config);
    });

    it("still saves keys where the browser offers no encryption", async () => {
      vi.stubGlobal("crypto", {});
      await saveConfigToDB(withKey);
      expect(await readRaw()).toEqual(withKey);
      expect(await loadConfigFromDB()).toEqual(withKey);
    });
  });

  describe("happy path", () => {
    it("saves and loads the config", async () => {
      await saveConfigToDB(config);
      expect(await loadConfigFromDB()).toEqual(config);
    });

    it("overwrites the previously saved config", async () => {
      await saveConfigToDB(config);
      const updated: StoredConfig = { ...config, lang: "en", dark: false };
      await saveConfigToDB(updated);
      expect(await loadConfigFromDB()).toEqual(updated);
    });

    it("saves API keys by default", async () => {
      await saveConfigToDB({ ...config, apiKeys: { ollama: "secret" } });
      expect((await loadConfigFromDB())?.apiKeys).toEqual({ ollama: "secret" });
    });

    it("does not save API keys when saving them is turned off", async () => {
      await saveConfigToDB({ ...config, apiKeys: { ollama: "first" } });
      await saveConfigToDB({
        ...config,
        apiKeys: { ollama: "secret" },
        saveApiKeys: false,
      });
      const loaded = await loadConfigFromDB();
      // Previously saved keys are removed by the overwrite
      expect(loaded).not.toHaveProperty("apiKeys");
      expect(loaded?.saveApiKeys).toBe(false);
      expect(loaded?.endpoint).toBe(config.endpoint);
    });

    it("returns null when nothing is stored", async () => {
      expect(await loadConfigFromDB()).toBeNull();
    });

    it("forgets stored API keys and keeps the rest of the config", async () => {
      await saveConfigToDB({ ...config, apiKeys: { ollama: "secret" } });
      await forgetStoredApiKeys();
      const loaded = await loadConfigFromDB();
      expect(loaded).not.toHaveProperty("apiKeys");
      expect(loaded?.saveApiKeys).toBe(false);
      expect(loaded?.systemPrompts).toEqual(config.systemPrompts);
    });

    it("forgets a key stored in the legacy apiKey field", async () => {
      await storeRaw({ ...config, apiKey: "legacy" });
      await forgetStoredApiKeys();
      const loaded = await loadConfigFromDB();
      expect(loaded).not.toHaveProperty("apiKey");
      expect(loaded?.endpoint).toBe(config.endpoint);
    });

    it("forgets nothing when no config is stored", async () => {
      await forgetStoredApiKeys();
      expect(await loadConfigFromDB()).toBeNull();
    });
  });

  describe("validation", () => {
    it("drops only the invalid fields", async () => {
      await storeRaw({
        ...config,
        model: 1,
        dark: "yes",
        reasoningEffort: "max",
        apiKeys: { ollama: "secret", openai: 5 },
        systemPrompts: { a: "keep", b: null },
      });
      const loaded = await loadConfigFromDB();
      expect(loaded).toMatchObject({
        endpoint: config.endpoint,
        provider: "ollama",
        lang: "ja",
        reasoningEffort: "medium",
        apiKeys: { ollama: "secret" },
        systemPrompts: { a: "keep" },
      });
      expect(loaded?.model).toBeUndefined();
      expect(loaded?.dark).toBeUndefined();
    });

    it("keeps the legacy apiKey for migration", async () => {
      await storeRaw({ ...config, apiKey: "legacy" });
      expect((await loadConfigFromDB())?.apiKey).toBe("legacy");
    });

    it("turns invalid key switches off", async () => {
      await storeRaw({ ...config, saveApiKeys: "x", sendApiKey: "x" });
      const loaded = await loadConfigFromDB();
      expect(loaded?.saveApiKeys).toBe(false);
      expect(loaded?.sendApiKey?.ollama).toBe(false);
    });

    it("turns off only the invalid per-provider key switch", async () => {
      await storeRaw({ ...config, sendApiKey: { ollama: "x", openai: true } });
      expect((await loadConfigFromDB())?.sendApiKey).toEqual({
        ollama: false,
        openai: true,
      });
    });

    it.each([
      ["provider", { provider: "unknown" }],
      ["endpoint", { endpoint: 1 }],
    ])(
      "resets the connection but keeps the rest when %s is invalid",
      async (_, invalid) => {
        await storeRaw({
          ...config,
          ...invalid,
          apiKey: "legacy",
          apiKeys: { ollama: "secret" },
        });
        const loaded = await loadConfigFromDB();
        expect(loaded).toMatchObject({
          provider: "openai",
          endpoint: "https://api.openai.com",
          apiKeys: { ollama: "secret" },
          systemPrompts: config.systemPrompts,
        });
        expect(loaded?.model).toBeUndefined();
        // Its provider is unknown, so it must not become the OpenAI key
        expect(loaded?.apiKey).toBeUndefined();
      },
    );

    it("falls back to the defaults for a record that is not an object", async () => {
      await storeRaw("broken");
      expect((await loadConfigFromDB())?.provider).toBe("openai");
    });
  });

  describe("error handling", () => {
    it("rejects when the database cannot be opened", async () => {
      // Opening with a lower version than the existing DB fails with VersionError
      await createEmptyDB(2);
      await expect(saveConfigToDB(config)).rejects.toMatchObject({
        name: "VersionError",
      });
      await expect(loadConfigFromDB()).rejects.toMatchObject({
        name: "VersionError",
      });
    });

    it("rejects and closes the DB when the object store is missing", async () => {
      await createEmptyDB(1);
      const close = vi.spyOn(IDBDatabase.prototype, "close");
      await expect(saveConfigToDB(config)).rejects.toMatchObject({
        name: "NotFoundError",
      });
      await expect(loadConfigFromDB()).rejects.toMatchObject({
        name: "NotFoundError",
      });
      expect(close).toHaveBeenCalledTimes(2);
    });

    it("rejects when the config cannot be cloned", async () => {
      const unclonable = {
        ...config,
        callback: () => {},
      } as unknown as StoredConfig;
      await expect(saveConfigToDB(unclonable)).rejects.toMatchObject({
        name: "DataCloneError",
      });
      // A failed save leaves existing data untouched
      expect(await loadConfigFromDB()).toBeNull();
    });

    it("rejects and closes the DB when the save transaction aborts", async () => {
      abortOn("put");
      const close = vi.spyOn(IDBDatabase.prototype, "close");
      await expect(saveConfigToDB(config)).rejects.toMatchObject({
        name: "AbortError",
      });
      expect(close).toHaveBeenCalledTimes(1);
    });

    it("rejects and closes the DB when the load transaction aborts", async () => {
      await saveConfigToDB(config);
      abortOn("get");
      const close = vi.spyOn(IDBDatabase.prototype, "close");
      await expect(loadConfigFromDB()).rejects.toMatchObject({
        name: "AbortError",
      });
      expect(close).toHaveBeenCalledTimes(1);
    });
  });
});
