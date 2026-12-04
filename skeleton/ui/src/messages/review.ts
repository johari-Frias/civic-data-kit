import { en } from "./en";
import type { MessageKey } from "./keys";

/**
 * Review marks of the Spanish catalogue: the role of the person who reviewed each key, or `null` while it waits
 * for review (requirement 6.3). Every key starts as `null`. Spec 17 (`i18n`) adds the review workflow.
 */
export const SPANISH_REVIEW: Record<MessageKey, string | null> = Object.fromEntries(
  (Object.keys(en) as MessageKey[]).map((key) => [key, null]),
) as Record<MessageKey, string | null>;
