"use client";
import { useId, type ReactNode } from "react";
import { Link as AriaLink } from "react-aria-components";
import { Card } from "./card";

export interface QuestionsListProps {
  /** The app's heading, such as "Ask the landlord". */
  heading: string;
  /** The questions in the order the app gives them. `href`, when given, opens the records behind the question. */
  questions: ReadonlyArray<{ text: string; href?: string }>;
}

/**
 * The questions card (docs/design.md 6.10, design-system requirement 19): a card with padding 18 and gap 10, the
 * heading at `--text-card-lg`, then an ordered list. Each item has a 28 px `accent` bubble with its number in
 * `on-accent` at 14 px weight 700, 12 px from the text at `--text-body-tight`. The bubble is hidden from screen readers,
 * because the list's own numbering says the number.
 *
 * A question with `href` is a link to the records behind it (19.2): `link` colour, weight 700 like every link
 * (design.md 4), and at least 44 px high so it can be tapped (design.md 5). A list item that is all link stands apart
 * from other text by its place, so it carries no underline, like the action links.
 */
export function QuestionsList({ heading, questions }: QuestionsListProps): ReactNode {
  const headingId = useId();
  return (
    <Card as="section" aria-labelledby={headingId} padding={18} className="flex flex-col gap-2.5">
      <h2 id={headingId} className="font-heading text-card-lg text-text">
        {heading}
      </h2>
      <ol className="flex flex-col gap-2.5">
        {questions.map((question, i) => (
          <li key={i} className="flex items-start gap-3" data-question={i + 1}>
            <span aria-hidden="true" className="flex size-bubble shrink-0 items-center justify-center rounded-pill bg-accent type-link text-on-accent">
              {i + 1}
            </span>
            {question.href === undefined ? (
              <span className="min-w-0 pt-px text-body-tight [overflow-wrap:anywhere]">{question.text}</span>
            ) : (
              <AriaLink href={question.href} className="block min-h-chip min-w-0 cursor-pointer pt-px text-body-tight font-bold text-link no-underline [overflow-wrap:anywhere] data-hovered:text-link-hover">
                {question.text}
              </AriaLink>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}
