import { z } from "zod";
import { fail, ok, problemsFromZod, type Result } from "./result";

const Text = z.string().trim().min(1, { message: "must not be empty" });

export const GlossaryEntrySchema = z
  .strictObject({
    datasetKey: Text,
    category: Text,
    plain: z.strictObject({ en: Text, es: Text }),
    sourceText: Text,
    reviewedBy: z.string(),
    reviewed: z.boolean(),
  })
  .superRefine((entry, ctx) => {
    if (entry.reviewed && entry.reviewedBy.trim() === "") {
      ctx.addIssue({ code: "custom", path: ["reviewedBy"], message: "must name the reviewer's role when the entry is reviewed" });
    }
  });
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;

export const GlossarySchema = z
  .strictObject({
    city: Text,
    entries: z.array(GlossaryEntrySchema),
  })
  .superRefine((glossary, ctx) => {
    const seen = new Map<string, number>();
    glossary.entries.forEach((entry, i) => {
      const key = `${entry.datasetKey}\u0000${entry.category}`;
      const first = seen.get(key);
      if (first !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["entries", i],
          message: `repeats dataset "${entry.datasetKey}" and category "${entry.category}" from entries[${first}]`,
        });
      } else {
        seen.set(key, i);
      }
    });
  });
export type Glossary = z.infer<typeof GlossarySchema>;

export function parseGlossary(json: unknown, file?: string): Result<Glossary> {
  const parsed = GlossarySchema.safeParse(json);
  return parsed.success ? ok(parsed.data) : fail(problemsFromZod(parsed.error, file));
}

/** Entries a person has reviewed. Only these may be shown to users. */
export function reviewedEntries(glossary: Glossary): GlossaryEntry[] {
  return glossary.entries.filter((e) => e.reviewed);
}

export function findEntry(
  glossary: Glossary,
  datasetKey: string,
  category: string,
  options: { includeUnreviewed?: boolean } = {},
): GlossaryEntry | undefined {
  return glossary.entries.find(
    (e) => e.datasetKey === datasetKey && e.category === category && (e.reviewed || options.includeUnreviewed === true),
  );
}
