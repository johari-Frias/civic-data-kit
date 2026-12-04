"use client";
/**
 * The `questions` part (lease-check design.md "The questions part", requirement 9): the questions to ask the landlord
 * that core's `questionsFor` derives from the building's own records (docs/decisions/002), in its order, under the
 * app's heading. The rules live in core and are not repeated here: this part only words each question with the app's
 * text for its rule ID and links it to exactly the records behind it, with the focused-records address of S11
 * (`focusedRecordsHash`). With no questions, the part draws nothing (9.5).
 */
import { QUESTION_RULES, type Question, type QuestionRule } from "@civic-data-kit/core";
import type { ReactNode } from "react";
import { QuestionsList } from "../../components/questions-list";
import { formatNumber } from "../../format/numbers";
import type { Locale } from "../../messages/keys";
import { useUi } from "../../provider";
import { fillText, type AppMessages, type Text } from "../app-messages";
import { focusedRecordsHash, type ReportView } from "../logic/report-view";

/** The group of `parts` that holds this part's wording: `heading` and one text per rule ID. */
export const QUESTIONS_GROUP = "questions";

/** The texts the part needs, as `parts.questions.<key>`: the heading, then one per rule of decision 002. */
export const QUESTION_TEXT_KEYS: readonly string[] = ["heading", ...QUESTION_RULES];

function headingOf(messages: AppMessages): string {
  const text = messages.parts?.[QUESTIONS_GROUP]?.heading;
  if (typeof text !== "string") throw new Error(`The app wording lacks parts.${QUESTIONS_GROUP}.heading (for the "questions" part).`);
  return text;
}

function ruleText(messages: AppMessages, rule: QuestionRule): Text {
  const text = messages.parts?.[QUESTIONS_GROUP]?.[rule];
  if (text === undefined) throw new Error(`The app wording lacks parts.${QUESTIONS_GROUP}.${rule} (for the "questions" part).`);
  return text;
}

/**
 * One item per question, in the given order: the app's wording for the rule, its plural form chosen with
 * `Intl.PluralRules` on `count`, with the question's numbers filled in, and the address that shows exactly its records.
 * `count` is written with the locale's number format; every other value as it is, so a year stays "2019" and a
 * category stays as the city published it.
 */
export function questionViews(questions: readonly Question[], messages: AppMessages, locale: Locale): Array<{ text: string; href: string }> {
  return questions.map((question) => {
    const params: Record<string, string | number> = {};
    for (const [name, value] of Object.entries(question.params)) params[name] = name === "count" ? value : String(value);
    const text = fillText(locale, ruleText(messages, question.ruleId), params, (value) => formatNumber(value, locale));
    return { text, href: focusedRecordsHash(question.recordIds) };
  });
}

export function QuestionsPart({ view, messages }: { view: ReportView; messages: AppMessages }): ReactNode {
  const ui = useUi();
  if (view.questions.length === 0) return null;
  return (
    <div data-part="questions">
      <QuestionsList heading={headingOf(messages)} questions={questionViews(view.questions, messages, ui.locale)} />
    </div>
  );
}
