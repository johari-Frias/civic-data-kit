"use client";
/**
 * The report actions (S2): a row under the address card with 44 px chips on `inset`. "Save" is a toggle: chosen, it
 * has the `action` fill, the check icon and the word "Saved", so the state is told by words and an icon, never by
 * colour alone (kit-ui requirement 12.1). Saved places stay in this browser (requirement 12.2). When saving is not
 * available, the chip is left out and the notice of S12 says so, and the rest of the report keeps working
 * (requirement 12.5). The row never prints (requirement 27.4).
 */
import type { App, Place } from "@civic-data-kit/core";
import { useEffect, useState, type ReactNode } from "react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { CHIP_SHAPE } from "../../components/chip";
import { cx } from "../../components/class-names";
import { Notice } from "../../components/notice";
import { Icon } from "../../icons";
import { useUi } from "../../provider";
import type { ReportTarget } from "../address";
import { browserStorage, isSaved, toggleSaved, type PlaceToSave } from "../logic/saved-store";

/** What the store keeps of a report's place: the target, the address and, for a business, the trade name (requirement 12.2). */
export function placeToSave(target: ReportTarget, place: Place): PlaceToSave {
  const out: PlaceToSave = { city: target.city, placeId: target.placeId, address: place.address };
  if (target.match !== undefined) out.match = target.match;
  if (place.kind === "business" && place.tradeName !== undefined) out.tradeName = place.tradeName;
  return out;
}

/** The save state: unknown until the browser's storage is read after hydration, then saved or not, or unavailable. */
type SaveState = { kind: "unknown" } | { kind: "ready"; saved: boolean } | { kind: "unavailable" };

function useSaveState(app: App, place: PlaceToSave): [SaveState, () => void] {
  const [state, setState] = useState<SaveState>({ kind: "unknown" });
  const { city, placeId } = place;
  useEffect(() => {
    const read = isSaved(browserStorage(), app, { city, placeId });
    setState(read.ok ? { kind: "ready", saved: read.saved } : { kind: "unavailable" });
  }, [app, city, placeId]);
  const toggle = (): void => {
    const result = toggleSaved(browserStorage(), app, place);
    setState(result.ok ? { kind: "ready", saved: result.saved } : { kind: "unavailable" });
  };
  return [state, toggle];
}

/** The chip look of S2: `inset` with `text`; chosen, `action` with `on-action`. */
export const ACTION_CHIP = (chosen: boolean): string => cx(CHIP_SHAPE, chosen ? "bg-action text-on-action" : "bg-inset text-text");

/** The print action of S2: opens the browser's print dialog with the report's print layout (requirement 27.1). */
export function PrintAction(): ReactNode {
  const ui = useUi();
  return (
    <AriaButton onPress={() => window.print()} className={ACTION_CHIP(false)} data-action="print">
      {ui.t("screen.print")}
    </AriaButton>
  );
}

export interface ReportActionsProps {
  app: App;
  target: ReportTarget;
  place: Place;
  /** Further actions after Save, in the same row (the print action). */
  children?: ReactNode;
}

export function ReportActions({ app, target, place, children }: ReportActionsProps): ReactNode {
  const ui = useUi();
  const [state, toggle] = useSaveState(app, placeToSave(target, place));
  const saved = state.kind === "ready" && state.saved;
  return (
    <div className="flex flex-col gap-3 print:hidden" data-report-actions="">
      <div className="flex flex-wrap gap-2">
        {state.kind !== "unavailable" && (
          <ToggleButton isSelected={saved} isDisabled={state.kind === "unknown"} onChange={toggle} className={ACTION_CHIP(saved)} data-action="save">
            {saved && <Icon name="check" size={16} />}
            <span>{ui.t(saved ? "screen.save.saved" : "screen.save.save")}</span>
          </ToggleButton>
        )}
        {children}
      </div>
      {state.kind === "unavailable" && <Notice kind="saving-unavailable" />}
    </div>
  );
}
