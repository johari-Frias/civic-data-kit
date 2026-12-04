"use client";
import type { CivicRecord } from "@civic-data-kit/core";
import { useId, type ReactNode } from "react";
import { ToggleButton, ToggleButtonGroup, type Key } from "react-aria-components";
import { Icon } from "../icons";
import { filterOptions, filterRecords, optionCount, type FilterValue } from "../logic/filters";
import type { MessageKey } from "../messages/keys";
import { useUi } from "../provider";
import { CHIP_SHAPE } from "./chip";
import { cx } from "./class-names";
import { SEVERITY_WORD } from "./severity-tag";

export interface RecordFiltersProps {
  /** Every record of the place. */
  records: readonly CivicRecord[];
  value: FilterValue;
  onChange(value: FilterValue): void;
}

type Field = keyof FilterValue;

const STATUS_WORD: Record<string, MessageKey> = { open: "status.open", closed: "status.closed", other: "status.other" };
const KIND_WORD: Record<string, MessageKey> = {
  violation: "record.kindPlural.violation",
  complaint: "record.kindPlural.complaint",
  inspection: "record.kindPlural.inspection",
  "service-request": "record.kindPlural.service-request",
  permit: "record.kindPlural.permit",
};
const LABEL: Record<Field, MessageKey> = { status: "filters.status", kind: "filters.kind", severity: "filters.severity" };
const WORDS: Record<Field, Record<string, MessageKey>> = { status: STATUS_WORD, kind: KIND_WORD, severity: SEVERITY_WORD };

/**
 * A filter chip (N7): the chip shape, `card` fill with `text` when not chosen, and `action` fill with `on-action` text
 * and the 16 px check icon before the word when chosen, so the choice is never told by colour alone (requirement 14.6).
 */
function FilterChip({ id, children }: { id: string; children: string }): ReactNode {
  return (
    <ToggleButton
      id={id}
      className={({ isSelected }) => cx(CHIP_SHAPE, isSelected ? "bg-action text-on-action" : "bg-card text-text")}
    >
      {({ isSelected }) => (
        <>
          {isSelected && <Icon name="check" size={16} />}
          <span>{children}</span>
        </>
      )}
    </ToggleButton>
  );
}

function FilterGroup({
  field,
  options,
  records,
  value,
  onChange,
}: {
  field: Field;
  options: readonly string[];
} & RecordFiltersProps): ReactNode {
  const ui = useUi();
  const labelId = useId();
  const choose = (keys: Set<Key>): void => {
    const [key] = [...keys];
    if (key === undefined) return;
    onChange({ ...value, [field]: String(key) } as FilterValue);
  };
  return (
    <div className="flex flex-col gap-1.5" data-filter={field}>
      <span id={labelId} className="pl-1 text-small font-bold text-text-muted">
        {ui.t(LABEL[field])}
      </span>
      <ToggleButtonGroup
        aria-labelledby={labelId}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[value[field]]}
        onSelectionChange={choose}
        className="flex flex-wrap gap-2"
      >
        <FilterChip id="all">{ui.t("filters.all", { count: optionCount(records, value, { [field]: "all" }) })}</FilterChip>
        {options.map((option) => (
          <FilterChip key={option} id={option}>
            {ui.t("filters.option", {
              word: ui.t(WORDS[field][option] as MessageKey),
              count: optionCount(records, value, { [field]: option } as Partial<FilterValue>),
            })}
          </FilterChip>
        ))}
      </ToggleButtonGroup>
    </div>
  );
}

/**
 * The record filters (requirements 14.5 and 14.6, N7): one group per field (status, kind, shared severity) that has
 * more than one value in the records (or a chosen value), each a single-choice toggle group of chips reading "{word} ({count})", with the
 * count the choice would leave. Below them, a polite status line says "Showing {shown} of {total} records", so the
 * number is announced after each change.
 */
export function RecordFilters({ records, value, onChange }: RecordFiltersProps): ReactNode {
  const ui = useUi();
  const options = filterOptions(records);
  // A group shows when its records have more than one value, or when a value is chosen in it, so a choice is always
  // visible and can be undone. A chosen value the records do not have keeps its chip (with its count, 0).
  const fields = (["status", "kind", "severity"] as const).filter((field) => options[field].length > 1 || value[field] !== "all");
  const shownOptions = (field: Field): string[] => {
    const present: string[] = options[field];
    const chosen = value[field];
    return chosen === "all" || present.includes(chosen) ? present : [...present, chosen];
  };
  const shown = filterRecords(records, value).length;
  return (
    <div className="flex flex-col gap-3" data-record-filters="">
      {fields.map((field) => (
        <FilterGroup key={field} field={field} options={shownOptions(field)} records={records} value={value} onChange={onChange} />
      ))}
      <p role="status" className="pl-1 text-small text-text-muted">
        {ui.t("filters.showing", { shown, total: records.length })}
      </p>
    </div>
  );
}
