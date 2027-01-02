import { type IDBPDatabase, openDB } from "idb";
import { providerSchema } from "./apiConfig";
import { ensureObjectStore, runInStore } from "./idb";
import { lenientArray, z } from "./zod";

const messageSchema = z.object({
  role: z.string(),
  content: z.string(),
  model: z.string().optional().catch(undefined),
  provider: providerSchema.optional().catch(undefined),
  reasoningEffort: z.string().optional().catch(undefined),
  tokensPerSecond: z.number().optional().catch(undefined),
  timestamp: z.number().optional().catch(undefined),
});
export type Message = z.infer<typeof messageSchema>;

/** A session without a usable id or messages is invalid; other fields fall back. */
const chatSessionSchema = z.object({
  id: z.string(),
  title: z.string().catch("New Chat"),
  messages: z.array(messageSchema),
  createdAt: z.number().catch(0),
  updatedAt: z.number().catch(0),
});
export type ChatSession = z.infer<typeof chatSessionSchema>;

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
    const stored = chatSessionSchema.safeParse(await store.get(session.id));
    await store.put({
      ...session,
      createdAt: stored.data?.createdAt ?? session.createdAt,
    });
  });
}

/** Load a single chat session by id, or null if it doesn't exist or is invalid. */
export async function loadChatSession(id: string): Promise<ChatSession | null> {
  const session: unknown = await runInStore(
    openChatDB,
    CHAT_STORE_NAME,
    "readonly",
    (store) => store.get(id),
  );
  return chatSessionSchema.safeParse(session).data ?? null;
}

/**
 * Load all chat sessions, sorted most-recently-updated first.
 * Invalid ones are left out but stay stored.
 */
export async function loadAllChatSessions(): Promise<ChatSession[]> {
  const stored: unknown[] = await runInStore(
    openChatDB,
    CHAT_STORE_NAME,
    "readonly",
    (store) => store.getAll(),
  );
  const sessions = lenientArray(chatSessionSchema).parse(stored);
  if (sessions.length < stored.length) {
    console.warn(
      `Skipped ${stored.length - sessions.length} invalid chat session(s)`,
    );
  }
  // Sort by last update, newest first
  return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Delete a chat session from IndexedDB by id. */
export async function deleteChatSession(id: string): Promise<void> {
  await runInStore(openChatDB, CHAT_STORE_NAME, "readwrite", (store) =>
    store.delete(id),
  );
}
