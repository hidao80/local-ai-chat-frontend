import { z } from "zod";

// Zod otherwise probes `new Function` to compile its parsers, which the CSP blocks and reports.
// Import `z` from this file, so this runs before any schema is created.
z.config({ jitless: true });

export { z };

/** An array that drops the items not matching `item` instead of failing as a whole. */
export function lenientArray<T>(item: z.ZodType<T>) {
  return z.array(z.unknown()).transform((values) =>
    values.flatMap((value) => {
      const result = item.safeParse(value);
      return result.success ? [result.data] : [];
    }),
  );
}
