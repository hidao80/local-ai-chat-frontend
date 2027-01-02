import type { ReasoningSupport } from "./apiConfig";
import { lenientArray, z } from "./zod";

/** Reasoning settings that select an effort level (as opposed to plain "on"/"off"). */
const EFFORT_OPTIONS = new Set(["low", "medium", "high"]);

/** Reasoning capability of one LM Studio model. */
export type LmStudioReasoning = {
  support: ReasoningSupport;
  /** Whether reasoning is on when the request does not specify it. */
  defaultOn: boolean;
};

/** A model that declares its reasoning options; `models` entries not matching this are left out. */
const nativeModelSchema = z.object({
  key: z.string().optional().catch(undefined),
  variants: lenientArray(z.string()).catch([]),
  selected_variant: z.string().optional().catch(undefined),
  capabilities: z.object({
    reasoning: z.object({
      allowed_options: lenientArray(z.string()),
      default: z.unknown().optional(),
    }),
  }),
});
const nativeModelsSchema = z.object({
  models: lenientArray(nativeModelSchema),
});

/** Classify `capabilities.reasoning.allowed_options` of LM Studio's native API. */
function classifyOptions(options: string[]): ReasoningSupport {
  if (options.some((o) => EFFORT_OPTIONS.has(o))) return "effort";
  if (options.includes("on")) {
    return options.includes("off") ? "toggle" : "fixed";
  }
  return "none";
}

/**
 * Map model ids to their reasoning capability from LM Studio's native
 * `GET /api/v1/models` response. Models without a reasoning config are omitted.
 * Variant ids (`key@quant`) are included so either form matches.
 */
export function parseLmStudioReasoning(
  data: unknown,
): Map<string, LmStudioReasoning> {
  const result = new Map<string, LmStudioReasoning>();
  const parsed = nativeModelsSchema.safeParse(data);
  if (!parsed.success) return result;
  for (const model of parsed.data.models) {
    const { allowed_options: options, default: defaultOption } =
      model.capabilities.reasoning;
    const support = classifyOptions(options);
    if (support === "none") continue;
    const info: LmStudioReasoning = {
      support,
      defaultOn: defaultOption !== "off",
    };
    for (const id of [model.key, model.selected_variant, ...model.variants]) {
      if (id !== undefined) result.set(id, info);
    }
  }
  return result;
}

/** Look up `modelId` (as listed by `/v1/models`), falling back to its base key. */
export function findLmStudioReasoning(
  reasoningById: Map<string, LmStudioReasoning>,
  modelId: string,
): LmStudioReasoning | undefined {
  return reasoningById.get(modelId) ?? reasoningById.get(modelId.split("@")[0]);
}

/**
 * Fetch per-model reasoning capability from LM Studio's native API.
 * Returns an empty map when the API is unavailable (LM Studio < 0.4, CORS, etc.)
 * so callers can fall back to name-based detection.
 */
export async function fetchLmStudioReasoning(
  endpoint: string,
  apiKey: string,
): Promise<Map<string, LmStudioReasoning>> {
  try {
    const res = await fetch(`${endpoint}/api/v1/models`, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    });
    if (!res.ok) return new Map();
    return parseLmStudioReasoning(await res.json());
  } catch {
    return new Map();
  }
}
