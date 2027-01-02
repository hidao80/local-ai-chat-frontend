import { type IDBPDatabase, openDB } from "idb";
import type { ApiConfig } from "./apiConfig";
import { ensureObjectStore, runInStore } from "./idb";

export type Message = {
  role: string;
  content: string;
  model?: string;
  provider?: ApiConfig["provider"];
  reasoningEffort?: string;
  tokensPerSecond?: number;
  timestamp?: number;
};

export type ChatSession = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
};

// IndexedDB operations
const CHAT_DB_NAME = "chat-history";
const CHAT_STORE_NAME = "sessions";
const CHAT_DB_VERSION = 1;

/** Open (and lazily create) the `chat-history` IndexedDB database. */
function openChatDB(): Promise<IDBPDatabase> {
  return openDB(CHAT_DB_NAME, CHAT_DB_VERSION, {
    upgrade: (db) => ensureObjectStore(db, CHAT_STORE_NAME, { keyPath: "id" }),
  });
}

/**
 * Persist (create or update) a chat session in IndexedDB.
 * An existing session keeps its original `createdAt`; the lookup and the write
 * share one transaction so no concurrent save can slip in between.
 */
export async function saveChatSession(session: ChatSession): Promise<void> {
  await runInStore(openChatDB, CHAT_STORE_NAME, "readwrite", async (store) => {
    const stored: ChatSession | undefined = await store.get(session.id);
    await store.put({
      ...session,
      createdAt: stored?.createdAt ?? session.createdAt,
    });
  });
}

/** Load a single chat session by id, or null if it doesn't exist. */
export async function loadChatSession(id: string): Promise<ChatSession | null> {
  const session: ChatSession | undefined = await runInStore(
    openChatDB,
    CHAT_STORE_NAME,
    "readonly",
    (store) => store.get(id),
  );
  return session || null;
}

/** Load all chat sessions, sorted most-recently-updated first. */
export async function loadAllChatSessions(): Promise<ChatSession[]> {
  const sessions: ChatSession[] = await runInStore(
    openChatDB,
    CHAT_STORE_NAME,
    "readonly",
    (store) => store.getAll(),
  );
  // Sort by last update, newest first
  return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Delete a chat session from IndexedDB by id. */
export async function deleteChatSession(id: string): Promise<void> {
  await runInStore(openChatDB, CHAT_STORE_NAME, "readwrite", (store) =>
    store.delete(id),
  );
}
