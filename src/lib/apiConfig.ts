import { z } from "./zod";

export const providerSchema = z.enum([
  "openai",
  "lmstudio",
  "gpt4all",
  "ollama",
  "llamacpp",
]);

export const reasoningEffortSchema = z.enum(["low", "medium", "high"]);

/**
 * - `effort`: selectable level (low/medium/high)
 * - `toggle`: can be switched on/off
 * - `fixed`: always reasons, not configurable
 * - `none`: no reasoning
 */
const reasoningSupportSchema = z.enum(["effort", "toggle", "fixed", "none"]);
export type ReasoningSupport = z.infer<typeof reasoningSupportSchema>;

/** One optional value per provider. */
function perProvider<T extends z.ZodType>(value: T) {
  return z.object({
    openai: value.optional(),
    lmstudio: value.optional(),
    gpt4all: value.optional(),
    ollama: value.optional(),
    llamacpp: value.optional(),
  });
}

/**
 * Connection settings for the configured LLM endpoint.
 * Only `provider` and `endpoint` can fail: an invalid optional field falls back
 * on its own, so one bad value does not discard the rest of a stored config.
 * Invalid key switches fall back to off, because unset means "send" / "save".
 */
export const apiConfigSchema = z.object({
  endpoint: z.string(),
  provider: providerSchema,
  /** API keys per provider. A key is only ever sent while its own provider is selected. */
  apiKeys: perProvider(z.string().catch("")).catch({}).optional(),
  /** Per-provider switch for sending the API key; unset means "send". */
  sendApiKey: perProvider(z.boolean().catch(false))
    .catch({
      openai: false,
      lmstudio: false,
      gpt4all: false,
      ollama: false,
      llamacpp: false,
    })
    .optional(),
  /** Whether API keys are persisted to IndexedDB; unset means "save". See `configStorage.ts` for how they are encrypted. */
  saveApiKeys: z.boolean().catch(false).optional(),
  model: z.string().optional().catch(undefined),
  reasoningEffort: reasoningEffortSchema.catch("medium").optional(),
  /** How the selected model's reasoning can be controlled, as detected from the model list. */
  reasoningSupport: reasoningSupportSchema.optional().catch(undefined),
  /** User's ON/OFF choice for a "toggle" model; undefined keeps the model default. */
  reasoningEnabled: z.boolean().optional().catch(undefined),
});
export type ApiConfig = z.infer<typeof apiConfigSchema>;

/** The config used until the user changes it. */
export const DEFAULT_CONFIG: ApiConfig = {
  endpoint: "https://api.openai.com",
  provider: "openai",
  model: undefined,
  reasoningEffort: "medium",
};

/** An `http(s)` URL, or a path on this site (for a reverse proxy). */
const endpointSchema = z.union([
  z.url({ protocol: /^https?$/ }),
  z.string().regex(/^\/(?!\/)/),
]);

/** Whether requests can be sent to the configured endpoint. GPT4ALL always uses the dev proxy instead. */
export function hasValidEndpoint(config: ApiConfig): boolean {
  return (
    config.provider === "gpt4all" ||
    endpointSchema.safeParse(config.endpoint).success
  );
}

/** The API key saved for the selected provider (shown in the settings form). */
export function getApiKey(config: ApiConfig): string {
  return config.apiKeys?.[config.provider] ?? "";
}

/** Whether the selected provider's API key may be sent. */
export function isSendingApiKey(config: ApiConfig): boolean {
  return config.sendApiKey?.[config.provider] ?? true;
}

/** The API key to put in the Authorization header, or "" when none should be sent. */
export function getAuthKey(config: ApiConfig): string {
  return isSendingApiKey(config) ? getApiKey(config) : "";
}

/** Save `apiKey` for the selected provider, leaving other providers' keys untouched. */
export function setApiKey(config: ApiConfig, apiKey: string): ApiConfig {
  return {
    ...config,
    apiKeys: { ...config.apiKeys, [config.provider]: apiKey },
  };
}

/** Turn sending the API key on/off for the selected provider. */
export function setSendApiKey(config: ApiConfig, send: boolean): ApiConfig {
  return {
    ...config,
    sendApiKey: { ...config.sendApiKey, [config.provider]: send },
  };
}

/** Hosts that never leave this device, where plain http is acceptable. */
function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    /^127(\.\d{1,3}){3}$/.test(hostname) ||
    hostname === "[::1]"
  );
}

/**
 * Whether `endpoint` sends messages and the API key unencrypted over a network:
 * an `http:` URL whose host is not this device. Unparsable input is not flagged.
 */
export function isInsecureRemoteEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "http:" && !isLoopbackHost(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Move a key saved in the legacy single `apiKey` field to its provider's slot.
 * The legacy key belonged to the provider it was saved with.
 */
export function migrateApiKey(
  stored: ApiConfig & { apiKey?: string },
): ApiConfig {
  const { apiKey, ...config } = stored;
  if (!apiKey || config.apiKeys?.[config.provider] !== undefined) return config;
  return setApiKey(config, apiKey);
}
